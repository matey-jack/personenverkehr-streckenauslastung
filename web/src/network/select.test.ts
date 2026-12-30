import { expect, test } from 'vitest'
import { decode } from '../data/decode.ts'
import {
  DIRECT,
  DORF,
  EASTERN,
  FELD,
  GABEL,
  HUBSTADT,
  KREUZ,
  networkFile,
  OST,
  routesFile,
  selectAround,
  VIA_DORF,
  WEST,
  WESTERN,
  withAbroad,
  withDistance,
} from '../testing/smallNetwork.ts'
import { MAX_HUB_DISTANCE_KM, selectGermany, selectNetwork } from './select.ts'

const network = decode(networkFile, routesFile)
/** The same with Ost and West so close that nothing is cut. */
const compact = withDistance(withDistance(network, OST, 100), WEST, -100)
const select = (...hubs: number[]) => selectAround(network, hubs)
const nodesOf = (...hubs: number[]) => selectAround(compact, hubs).stations.map(({ node }) => node)

test('shows nothing without a selected hub station', () => {
  expect(select()).toEqual({ routes: [], ranges: [], stations: [] })
})

test('shows the routes with a route span that stops at a hub station, but not those that only pass it', () => {
  expect(select(GABEL).routes).toEqual([1, 2])
  expect(select(HUBSTADT).routes).toEqual([0, 1, 3])
  expect(select(GABEL, HUBSTADT).routes).toEqual([0, 1, 2, 3])
})

test('shows the whole regular coverage of the routes, but only the used part of a line', () => {
  expect(selectAround(compact, [GABEL]).ranges).toEqual([
    { line: VIA_DORF, from: 0, to: 2 },
    { line: DIRECT, from: 0, to: 1 },
    // Only the coverage of RB2a, not a path, leads to Ost.
    { line: EASTERN, from: 0, to: 2 },
    { line: WESTERN, from: 0, to: 1 },
  ])
})

test('shows the paths of all route spans of a route, even if they are not connected or not in the coverage', () => {
  const routeSpans = network.routeSpans.with(3, { ...network.routeSpans[3], route: 3 })
  const lines = network.lines.map((line) => ({
    ...line,
    // Of RE1, which also uses the direct line, nothing is left.
    sections: line.sections.map((section) => ({
      ...section,
      routes: [],
      routeSpans: section.routeSpans.filter((span) => span !== 0),
    })),
  }))
  // The route span from Gabel to Kreuz now belongs to S3, which is connected to Hubstadt by another route span.
  const { ranges } = selectAround({ ...network, lines, routeSpans }, [HUBSTADT])
  expect(ranges).toContainEqual({ line: DIRECT, from: 0, to: 1 })
})

test('cuts regular coverage and paths at the distance from the nearest selected hub station', () => {
  const eastern = (km: number, ...hubs: number[]) =>
    selectAround(withDistance(network, OST, km), hubs).ranges.find(({ line }) => line === EASTERN)?.to
  expect(eastern(MAX_HUB_DISTANCE_KM - 1, HUBSTADT)).toBe(2)
  expect(eastern(MAX_HUB_DISTANCE_KM + 1, HUBSTADT)).toBe(1)
  // Gabel is about 35 km closer to Ost.
  expect(eastern(MAX_HUB_DISTANCE_KM + 1, GABEL)).toBe(2)
  expect(eastern(MAX_HUB_DISTANCE_KM + 1, HUBSTADT, GABEL)).toBe(2)
  expect(select(HUBSTADT).ranges).toEqual([
    { line: VIA_DORF, from: 0, to: 2 },
    { line: DIRECT, from: 0, to: 1 },
    { line: EASTERN, from: 0, to: 1 },
    { line: WESTERN, from: 0, to: 1 },
  ])
})

test('has the stations in the same order whatever is selected, so that their elements stay in place', () => {
  expect(nodesOf(GABEL)).toEqual([DORF, FELD, GABEL, HUBSTADT, KREUZ, OST])
  expect(nodesOf(HUBSTADT, GABEL)).toEqual([DORF, FELD, GABEL, HUBSTADT, KREUZ, OST, WEST])
})

test('splits the used parts of a line where a section between them is unused', () => {
  const lines = compact.lines.with(EASTERN, {
    nodes: [GABEL, FELD, DORF, OST],
    sections: [[1], [], [1]].map((routeSpans) => ({ medianSecs: 60, tripDays: 1, routeSpans, routes: [] })),
  })
  const { ranges } = selectAround({ ...compact, lines }, [GABEL])
  expect(ranges.filter((range) => range.line === EASTERN)).toEqual([
    { line: EASTERN, from: 0, to: 1 },
    { line: EASTERN, from: 2, to: 3 },
  ])
})

test('tells the kinds of stations apart by the whole network, not by the part shown', () => {
  const kinds = new Map(selectAround(compact, [HUBSTADT]).stations.map(({ node, kind }) => [node, kind]))
  expect(kinds).toEqual(
    new Map([
      [DORF, 'stopping-station'],
      [FELD, 'stopping-station'],
      [GABEL, 'hub'],
      [HUBSTADT, 'hub'],
      [KREUZ, 'junction'],
      [OST, 'terminal'],
      [WEST, 'terminal'],
    ]),
  )
})

test('knows which hub stations would add a route', () => {
  const adding = (...hubs: number[]) =>
    select(...hubs)
      .stations.filter((station) => station.addsRoute)
      .map(({ node }) => node)
  expect(adding(GABEL)).toEqual([HUBSTADT])
  expect(adding(HUBSTADT)).toEqual([GABEL])
  expect(adding(GABEL, HUBSTADT)).toEqual([])
  // If the only route span that stops at Gabel but not at Hubstadt belongs to RB2a, Hubstadt already shows its route.
  const routeSpans = network.routeSpans.with(3, { ...network.routeSpans[3], route: 1 })
  expect(selectAround({ ...network, routeSpans }, [HUBSTADT]).stations.some((s) => s.addsRoute)).toBe(false)
})

test('shows a selected hub station even if its routes have neither a path nor regular coverage', () => {
  const routeSpans = network.routeSpans.filter((span) => span.path === null)
  const lines = network.lines.map((line) => ({
    ...line,
    sections: line.sections.map((section) => ({ ...section, routeSpans: [], routes: [] })),
  }))
  expect(selectAround({ ...network, lines, routeSpans }, [HUBSTADT])).toEqual({
    routes: [3],
    ranges: [],
    stations: [{ node: HUBSTADT, kind: 'hub', addsRoute: false }],
  })
})

test('without hub stations, shows everything the given routes use, however far away', () => {
  expect(selectNetwork(network, [0, 1, 2, 3]).ranges).toEqual([
    { line: VIA_DORF, from: 0, to: 2 },
    { line: DIRECT, from: 0, to: 1 },
    { line: EASTERN, from: 0, to: 2 },
    { line: WESTERN, from: 0, to: 2 },
  ])
  const { routes, ranges, stations } = selectNetwork(network, [2])
  expect(routes).toEqual([2])
  expect(ranges).toEqual([{ line: DIRECT, from: 0, to: 1 }])
  expect(stations.map(({ node }) => node)).toEqual([GABEL, KREUZ])
})

test('without hub stations to select, they are drawn like any other station and add nothing', () => {
  const { stations } = selectNetwork(network, [1])
  expect(stations.find(({ node }) => node === GABEL)).toEqual({ node: GABEL, kind: 'junction', addsRoute: false })
  expect(stations.find(({ node }) => node === HUBSTADT)?.kind).toBe('stopping-station')
})

test('for Germany, shows the route spans with a line section within it, up to the first station abroad', () => {
  // RE1 crosses the border at Kreuz and comes back at Gabel. RB2a only crosses it, and RB2b is entirely abroad.
  const { shown } = selectGermany(withAbroad(network, [GABEL, DORF, KREUZ]))
  expect(shown.routes).toEqual([0])
  expect(shown.ranges).toEqual([
    { line: EASTERN, from: 0, to: 2 },
    { line: WESTERN, from: 0, to: 2 },
  ])
  expect(shown.stations.map(({ node }) => node)).toEqual([FELD, GABEL, HUBSTADT, KREUZ, OST, WEST])
  // By the whole network, although only one of its line sections is shown.
  expect(shown.stations.find(({ node }) => node === KREUZ)?.kind).toBe('junction')
})

test('for Germany, the regular coverage counts only for routes with a route span to show', () => {
  // The coverage of RB2a leads from Feld to Ost, but none of its paths does.
  expect(selectGermany(withAbroad(network, [GABEL, DORF, KREUZ, HUBSTADT, WEST])).shown.routes).toEqual([0])
  // With a path within Germany, its coverage is shown as well.
  const { shown } = selectGermany(withAbroad(network, [KREUZ, OST, HUBSTADT, WEST]))
  expect(shown.routes).toEqual([0, 1])
  expect(shown.ranges).toContainEqual({ line: EASTERN, from: 0, to: 2 })
})

test('for Germany, leaves out the other route spans of a shown route, and other routes on the line sections', () => {
  // Of RB2a, only the route span from Feld runs within Germany, not the one from Dorf to Kreuz.
  const german = selectGermany(withAbroad(network, [DORF, KREUZ, OST, HUBSTADT, WEST]))
  expect(german.shown.routes).toEqual([0, 1])
  expect(german.network.routes.map((route) => route.routeSpans)).toEqual([[0], [1], [], []])
  // RB2b also runs here.
  expect(german.network.lines[DIRECT].sections[0]).toMatchObject({ routeSpans: [0], routes: [0] })
  expect(german.network.lines[VIA_DORF].sections[1].routeSpans).toEqual([1])
})

test('for Germany, shows all routes with a known path if no station is abroad', () => {
  expect(selectGermany(network).shown).toEqual(selectNetwork(network, [0, 1, 2]))
})

test('for Germany, leaves out the European Sleeper and the line sections that only it uses', () => {
  const routes = network.routes.with(0, { ...network.routes[0], agency: 'European Sleeper' })
  const { shown } = selectGermany({ ...network, routes })
  expect(shown.routes).toEqual([1, 2])
  // Only RE1 runs to West.
  expect(shown.ranges).toContainEqual({ line: WESTERN, from: 0, to: 1 })
  expect(selectNetwork({ ...network, routes }, [0, 1, 2, 3]).routes).toContain(0)
})
