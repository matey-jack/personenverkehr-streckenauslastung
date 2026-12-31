// Which hops become line sections by which rule? See DomainRethought.md, "Which hops are line sections?".
//
//   node compareNetworks.mjs [--list]
//
// --list prints the long line sections of each network.
import { parseArgs } from 'node:util'
import { openLab, printTable, regionalNetwork } from './data.mjs'
import {
  fastestPath,
  graphOf,
  isTooFast,
  isTooFastBySection,
  loadHops,
  shortestFirst,
  witnessedHops,
} from './networks.mjs'

const { values: options } = parseArgs({ options: { list: { type: 'boolean', default: false } } })
const LONG_KM = 20

/** Hops on German high-speed lines. Longer ones may be explained by shorter ones, but never by the old line. */
const highSpeedHops = [
  ['Göttingen', 'Hannover Hbf'],
  ['Göttingen', 'Kassel Bahnhof Wilhelmshöhe'],
  ['Kassel Bahnhof Wilhelmshöhe', 'Fulda Bahnhof'],
  ['Fulda Bahnhof', 'Würzburg Hbf'],
  ['Stuttgart Hbf', 'Mannheim Hbf'],
  ['Stuttgart Hbf', 'Karlsruhe Hbf'],
  ['Stuttgart Hbf', 'Ulm Hbf'],
  ['Siegburg Bf', 'Montabaur Bahnhof'],
  ['Limburg (Lahn) Süd (ICE)', 'Montabaur Bahnhof'],
  ['Frankfurt (Main) Flughafen Fernbahnhof', 'Limburg (Lahn) Süd (ICE)'],
  ['Siegburg Bf', 'Frankfurt (Main) Flughafen Fernbahnhof'],
  ['Halle (Saale) Hbf', 'Erfurt Hbf'],
  ['Leipzig Hbf', 'Erfurt Hbf'],
  ['Bamberg', 'Erfurt Hbf'],
  ['Ingolstadt Hbf', 'Nürnberg Hbf'],
  ['Wiesbaden Hbf', 'Limburg (Lahn) Süd (ICE)'],
]

const { stations, hops } = await loadHops(await openLab())
const nameOf = (hop) => `${hop.x.sname} – ${hop.y.sname}`
const minutes = (secs) => Math.round(secs / 60)
const describe = (path) => (path ? `${minutes(path.secs)} min, ${path.count} stations, ${Math.round(path.km)} km` : '')
const inGermany = (...ends) => ends.every(({ sid }) => sid.startsWith('de:'))
const isLong = ({ x, y, km }) => km >= LONG_KM && inGermany(x, y)

const highSpeed = highSpeedHops.map(([from, to]) => {
  const hop = hops.find(({ x, y }) => (x.sname === from && y.sname === to) || (x.sname === to && y.sname === from))
  if (!hop) throw new Error(`no hop ${from} – ${to}`)
  return hop
})

const { nodes, lines } = regionalNetwork()
const committed = new Set(
  lines.flatMap(({ nodes: line }) =>
    line.slice(1).map((node, i) => [nodes[line[i]].id, nodes[node].id].sort().join(' ')),
  ),
)

const networks = {
  'no witness, times ignored': { sections: witnessedHops(hops, { timed: false }) },
  'no witness that fits the time': { sections: witnessedHops(hops, { timed: true }) },
  'shortest first, medians': shortestFirst(stations, hops, 'median'),
  'shortest first, fast times': shortestFirst(stations, hops, 'fast'),
  'the same, limits by section': shortestFirst(stations, hops, 'fast', isTooFastBySection),
}
console.log(`${hops.length} hops, ${committed.size} line sections in network.json\n`)

const summary = []
const highSpeedRows = new Map(highSpeed.map((hop) => [hop, { hop: nameOf(hop), min: minutes(hop.fast) }]))
for (const [rule, { sections, explained }] of Object.entries(networks)) {
  const graph = graphOf(stations, sections, explained && !rule.endsWith('medians') ? 'fast' : 'median')
  const long = sections.filter(isLong)
  const around = new Map(long.map((hop) => [hop, fastestPath(graph, hop, { banned: new Set([hop.edge]) })]))
  const isSection = new Set(sections)
  summary.push({
    rule,
    sections: sections.length,
    'in network.json': sections.filter(({ x, y }) => committed.has([x.sid, y.sid].sort().join(' '))).length,
    [`${LONG_KM} km or more`]: long.length,
    'of them explained by others': long.filter((hop) => !isTooFast(hop, around.get(hop))).length,
    'only long-distance, in Germany': sections.filter(
      ({ x, y, tripDays, longDistanceDays }) => inGermany(x, y) && tripDays === longDistanceDays,
    ).length,
    'high-speed hops': `${highSpeed.filter((hop) => isSection.has(hop)).length} of ${highSpeed.length}`,
  })
  for (const [hop, row] of highSpeedRows) {
    row[rule] = isSection.has(hop) ? 'section' : explained ? describe(explained.get(hop)) : 'filled'
  }
  if (options.list) {
    console.log(`Long line sections: ${rule}`)
    printTable(
      long
        .sort((x, y) => isTooFast(x, around.get(x)) - isTooFast(y, around.get(y)) || y.tripDays - x.tripDays)
        .map((hop) => ({
          hop: nameOf(hop),
          km: Math.round(hop.km),
          min: minutes(hop.fast),
          'trip days': hop.tripDays,
          'long-distance': hop.longDistanceDays,
          'explained by others': isTooFast(hop, around.get(hop)) ? 'no' : 'YES',
          'fastest other path': describe(around.get(hop)),
        })),
    )
    console.log()
  }
}
printTable(summary)
console.log('\nHops on high-speed lines: a line section, filled by a single trip, or the path that explains them')
printTable([...highSpeedRows.values()])
