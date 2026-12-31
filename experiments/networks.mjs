// Networks built from the hops of all trips, by different rules, shared by the experiments. See DomainRethought.md,
// "Which hops are line sections?".
import { km } from './data.mjs'
import { compare, Graph, pathOf } from './graph.mjs'

/** The value below which the share [q] of the total weight is. [entries] are pairs [value, weight]. */
function quantile(entries, q) {
  const sorted = [...entries].sort((x, y) => x[0] - y[0])
  const total = sorted.reduce((sum, [, weight]) => sum + weight, 0)
  let soFar = 0
  for (const [value, weight] of sorted) {
    soFar += weight
    if (soFar >= q * total) return value
  }
}

/**
 * All hops of the long-distance and regional trips, both directions as one, that run on 10 dates or more. Each has:
 * - a and b: its stations as numbers, x and y: the same as rows of the table stations
 * - fast and median: the 10 % quantile and the median of its travel time in seconds, weighted by trip days
 * - km as the crow flies, tripDays, and longDistanceDays: those of the long-distance trips
 * - witnesses: how trips get from one to the other that stop in between, as { secs, count }: the median travel time
 *   including the stops, by the number of stations in between
 */
export async function loadHops(lab) {
  const stations = await lab('select * from stations order by sid')
  const numbers = new Map(stations.map(({ sid }, i) => [sid, i]))
  const used = `select * from trips where ld or regional`
  const times = await lab(`
    with days as (select service_id, count(*) n from sd group by 1)
    select least(a, b) a, greatest(a, b) b, (arr - dep)::int secs, ld, sum(n)::int trip_days
    from hops join (${used}) using (trip_id) join days using (service_id) where a <> b and arr >= dep group by all`)
  const dates = await lab(`
    select a, b, count(distinct day)::int dates from (
      select distinct least(a, b) a, greatest(a, b) b, service_id from hops join (${used}) using (trip_id)
    ) join sd using (service_id) group by all having dates >= 10`)
  const witnesses = await lab(`
    with ends as (select distinct least(a, b) a, greatest(a, b) b from hops join (${used}) using (trip_id)),
      stops as (select ts.* from ts join (${used}) using (trip_id))
    select ends.a, ends.b, y.pos - x.pos - 1 count, median(y.a - x.d)::int secs
    from stops x join stops y on y.trip_id = x.trip_id and y.pos > x.pos + 1
    join ends on ends.a = least(x.sid, y.sid) and ends.b = greatest(x.sid, y.sid)
    where x.sid <> y.sid group by all`)

  const hops = new Map()
  for (const { a, b } of dates) {
    const [x, y] = [stations[numbers.get(a)], stations[numbers.get(b)]]
    const hop = { a: numbers.get(a), b: numbers.get(b), x, y, km: km(x, y), times: [], witnesses: [] }
    hops.set(`${a} ${b}`, { ...hop, tripDays: 0, longDistanceDays: 0 })
  }
  for (const { a, b, secs, ld, trip_days: tripDays } of times) {
    const hop = hops.get(`${a} ${b}`)
    if (!hop) continue
    hop.times.push([secs, tripDays])
    hop.tripDays += tripDays
    if (ld) hop.longDistanceDays += tripDays
  }
  for (const { a, b, count, secs } of witnesses) hops.get(`${a} ${b}`)?.witnesses.push({ count, secs })
  for (const hop of hops.values()) {
    hop.fast = quantile(hop.times, 0.1)
    hop.median = quantile(hop.times, 0.5)
  }
  return { stations, hops: [...hops.values()] }
}

/** The hops without a witness for a station in between. If [timed], one only counts if the hop isn't too fast for it. */
export const witnessedHops = (hops, { timed }) =>
  hops.filter(
    ({ fast, witnesses }) => !witnesses.some(({ secs, count }) => !timed || compare(fast, secs, count) !== 'too fast'),
  )

const withoutStops = (edge) => Math.max(edge.secs / 2, edge.secs - 90 * (edge.inner.length + 1))

/** The fastest path of [hop] without stops in [graph], without the edges [banned]; null if none takes up to [max]. */
export function fastestPath(graph, hop, { banned, max } = {}) {
  const edges = graph.shortest(hop.a, hop.b, withoutStops, { bannedEdges: banned, max })
  return edges && pathOf(edges)
}

/** Whether [hop] is too fast for [path] by the limits of today, which look at the path as a whole; also without a path. */
export const isTooFast = (hop, path) => !path || compare(hop.fast, path.secs, path.count) === 'too fast'

/**
 * The same, but where only long-distance trains run, the times are already those of fast trains. So on these line
 * sections the hop can save no more than a stop at one of their ends (90 s), and the limits only apply to the others.
 */
export function isTooFastBySection(hop, path) {
  if (!path) return true
  const fastEdges = path.edges.filter((edge) => edge.onlyLongDistance)
  const fastSecs = fastEdges.reduce((sum, edge) => sum + edge.secs, 0)
  if (fastEdges.length === path.edges.length) return hop.fast < fastSecs - 90 * path.count - 90
  const rest = Math.max(0, hop.fast - (fastSecs - 90 * fastEdges.length))
  return compare(rest, path.secs - fastSecs, path.count) === 'too fast'
}

const addSection = (graph, hop, time) =>
  graph.addEdge(hop.a, hop.b, {
    secs: hop[time],
    km: hop.km,
    onlyLongDistance: hop.longDistanceDays === hop.tripDays,
  })

/** A graph of [hops]. Each gets the ID of its edge as `edge`. [time] is 'median' or 'fast'. */
export function graphOf(stations, hops, time) {
  const graph = new Graph(stations.length)
  for (const hop of hops) hop.edge = addSection(graph, hop, time)
  return graph
}

/**
 * Builds the network from the shortest hop to the longest: a hop becomes a line section if it is too fast for the
 * fastest path through the line sections that exist so far, which [tooFast] decides. Returns the hops that did, all
 * others in `explained` with their path, and the graph.
 */
export function shortestFirst(stations, hops, time, tooFast = isTooFast) {
  const graph = new Graph(stations.length)
  const sections = []
  const explained = new Map()
  for (const hop of [...hops].sort((x, y) => x.fast - y.fast || x.km - y.km)) {
    // By the limits, a hop is too fast for all paths that take longer than this, so the search can end there.
    const path = fastestPath(graph, hop, { max: 2 * (hop.fast + 90) })
    if (tooFast(hop, path)) {
      hop.edge = addSection(graph, hop, time)
      sections.push(hop)
    } else explained.set(hop, path)
  }
  return { sections, explained, graph }
}
