// The hidden-stop test, see DomainRethought.md, "The hidden-stop test": hides stops of long-distance trips and checks
// whether the path chosen between the remaining ones still passes them.
//
//   node hiddenStops.mjs [--network=shortestFirst] [--stopCost=90] [--candidates=5] [--failures="closest time"]
//
// The network is the regional one that the pipeline wrote, or one that is built from all hops, see networks.mjs:
// shortestFirst, or shortestFirstBySection with the limits applied by line section.
// --failures lists the hops with the most trip days that this rule gets wrong.
import { parseArgs } from 'node:util'
import { km, openLab, printTable, regionalNetwork } from './data.mjs'
import { compare, contractedGraph, estimate, pathOf } from './graph.mjs'
import { isTooFast, isTooFastBySection, loadHops, shortestFirst } from './networks.mjs'

const { values: options } = parseArgs({
  options: {
    network: { type: 'string', default: 'regional' },
    stopCost: { type: 'string', default: '90' },
    candidates: { type: 'string', default: '5' },
    failures: { type: 'string' },
  },
})
const stopCost = Number(options.stopCost)

/** What the candidates are searched by: the cost of an edge. An edge passes [inner] and ends at one more station. */
const searches = {
  'regional time': (edge) => edge.secs,
  'time of a fast train': (edge) => {
    const atSpeed = (kmh) => (edge.km / kmh) * 3600
    return Math.max(atSpeed(160), Math.min(edge.secs - 75 * (edge.inner.length + 1), atSpeed(80)))
  },
}

const leastBy = (paths, value) => paths.reduce((best, path) => (value(path) < value(best) ? path : best))
const comparedAs = (paths, secs, ...results) =>
  paths.filter((path) => results.includes(compare(secs, path.secs, path.count)))
const notTooFast = (paths, secs) => {
  const possible = paths.filter((path) => compare(secs, path.secs, path.count) !== 'too fast')
  return possible.length ? possible : paths
}

/** How a path is chosen among the candidates [paths] for a hop of [secs] that really passes [hidden]. */
const rules = {
  'closest time (as now)': (paths, secs) => {
    const fitting = comparedAs(paths, secs, 'fits')
    const possible = fitting.length ? fitting : comparedAs(paths, secs, 'rather fast', 'rather slow')
    return possible.length ? leastBy(possible, (path) => Math.abs(estimate(path) - secs)) : paths[0]
  },
  'fastest, not too fast': (paths, secs) => leastBy(notTooFast(paths, secs), estimate),
  'shortest, not too fast': (paths, secs) => leastBy(notTooFast(paths, secs), (path) => path.km),
  'fastest, ignoring the time': (paths) => leastBy(paths, (path) => path.secs),
  'shortest, ignoring the time': (paths) => leastBy(paths, (path) => path.km),
  'any candidate (upper bound)': (paths, _secs, hidden) => paths.find((path) => passes(path, hidden)) ?? paths[0],
}
const passes = (path, hidden) => hidden.every((node) => path.between.has(node))

const regional = regionalNetwork()
const inRegionalNetwork = new Set(regional.nodes.map(({ id }) => id))
const lab = await openLab()

/** The nodes with id and name, and the line sections as { a, b, secs, km } with the numbers of their nodes. */
async function chosenNetwork() {
  const tooFast = { shortestFirst: isTooFast, shortestFirstBySection: isTooFastBySection }[options.network]
  if (tooFast) {
    const { stations, hops } = await loadHops(lab)
    const { sections } = shortestFirst(stations, hops, 'fast', tooFast)
    return {
      nodes: stations.map(({ sid, sname }) => ({ id: sid, name: sname })),
      sections: sections.map(({ a, b, fast, km }) => ({ a, b, secs: fast, km })),
    }
  }
  if (options.network !== 'regional') throw new Error(`unknown network: ${options.network}`)
  const { nodes, lines } = regional
  const sections = lines.flatMap(({ nodes: line, medianSecs }) =>
    medianSecs.map((secs, i) => ({ a: line[i], b: line[i + 1], secs, km: km(nodes[line[i]], nodes[line[i + 1]]) })),
  )
  return { nodes, sections }
}
const { nodes, sections } = await chosenNetwork()
const nodeOf = new Map(nodes.map((node, i) => [node.id, i]))

// The cases: three or four stops in a row, with the running times in between and without the standing times.
const rows = await lab(`
  with h as (
    select trip_id, service_id, a, arr - dep t1, b, lead(b) over w b2, lead(arr - dep) over w t2,
      lead(b, 2) over w b3, lead(arr - dep, 2) over w t3
    from hops join trips using (trip_id) where ld
    window w as (partition by trip_id order by pos)
  ), days as (select service_id, count(*) n from sd group by 1)
  select a, [b] hidden, b2 b, (t1 + t2)::int secs, sum(n)::int trip_days from h join days using (service_id)
  where b2 is not null and a <> b2 group by all
  union all
  select a, [b, b2], b3, (t1 + t2 + t3)::int, sum(n)::int from h join days using (service_id)
  where b3 is not null and a <> b3 and a <> b2 and b <> b3 group by all`)
const cases = rows
  .map((row) => ({ ...row, hidden: row.hidden.items ?? row.hidden }))
  .filter(({ a, b }) => a.startsWith('de:') && b.startsWith('de:'))
  .filter(({ a, hidden, b }) => [a, ...hidden, b].every((id) => inRegionalNetwork.has(id)))
  .map(({ a, hidden, b, secs, trip_days }) => ({
    a: nodeOf.get(a),
    hidden: hidden.map((id) => nodeOf.get(id)),
    b: nodeOf.get(b),
    secs,
    tripDays: trip_days,
  }))

const ends = new Set(cases.flatMap(({ a, hidden, b }) => [a, ...hidden, b]))
const graph = contractedGraph(nodes.length, sections, ends)

const results = new Map(Object.keys(rules).map((rule) => [rule, { rule }]))
for (const [search, cost] of Object.entries(searches)) {
  const cache = new Map()
  const candidates = ({ a, b }) => {
    const key = `${a} ${b}`
    if (!cache.has(key)) cache.set(key, graph.shortestPaths(a, b, Number(options.candidates), cost).map(pathOf))
    return cache.get(key)
  }
  for (const hiddenCount of [1, 2]) {
    const chosen = cases.filter(({ hidden }) => hidden.length === hiddenCount)
    const total = chosen.reduce((sum, { tripDays }) => sum + tripDays, 0)
    if (search === 'regional time') console.log(`${hiddenCount} hidden: ${chosen.length} cases, ${total} trip days`)
    for (const [rule, choose] of Object.entries(rules)) {
      let right = 0
      const wrong = new Map()
      for (const one of chosen) {
        const paths = candidates(one)
        if (!paths.length) continue
        if (passes(choose(paths, one.secs - stopCost * hiddenCount, one.hidden), one.hidden)) right += one.tripDays
        else {
          const names = [one.a, ...one.hidden, one.b].map((node) => nodes[node].name).join(' > ')
          wrong.set(names, (wrong.get(names) ?? 0) + one.tripDays)
        }
      }
      results.get(rule)[`${search}, ${hiddenCount}`] = ((100 * right) / total).toFixed(1)
      if (options.failures && rule.startsWith(options.failures)) {
        console.log(`\nWrong most often: ${rule}, candidates by ${search}, ${hiddenCount} hidden`)
        const worst = [...wrong].sort((x, y) => y[1] - x[1]).slice(0, 15)
        printTable(worst.map(([hop, tripDays]) => ({ tripDays, hop })))
      }
    }
  }
}
console.log(
  `\n% of the trip days whose path passes all hidden stops, by the search for candidates and the hidden stops`,
)
printTable([...results.values()])
