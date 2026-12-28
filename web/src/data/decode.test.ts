import { describe, expect, test } from 'vitest'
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
  servicesFile,
  VIA_DORF,
  WEST,
  WESTERN,
} from '../testing/smallNetwork.ts'
import { decode } from './decode.ts'

const network = decode(networkFile, servicesFile)

test('counts the sections at each node', () => {
  const counts = network.nodes.map((node) => node.sectionCount)
  expect(counts[KREUZ]).toBe(3)
  expect(counts[GABEL]).toBe(3)
  expect([DORF, FELD, HUBSTADT].map((node) => counts[node])).toEqual([2, 2, 2])
  expect([OST, WEST].map((node) => counts[node])).toEqual([1, 1])
})

test('projects the coordinates to kilometres', () => {
  const [hub, west] = [HUBSTADT, WEST].map((node) => network.nodes[node].position)
  expect(hub.x - west.x).toBeGreaterThan(205)
  expect(hub.x - west.x).toBeLessThan(215)
})

test('turns columns into objects', () => {
  expect(network.nodes[GABEL]).toMatchObject({ id: 'gabel', name: 'Gabel' })
  expect(network.lines[EASTERN].nodes).toEqual([GABEL, FELD, OST])
  expect(network.lines[EASTERN].sections[1]).toMatchObject({ medianSecs: 5400, tripDays: 300 })
  expect(network.routes[1]).toMatchObject({ id: 'rb2-north', shortName: 'RB2', agency: 'Nordbahn', routeSpans: [1, 2] })
  expect(network.hubs).toEqual([
    { node: HUBSTADT, rank: 3 },
    { node: GABEL, rank: 2 },
  ])
})

test('names route spans with their suffix', () => {
  expect(network.routeSpans.map((span) => span.name)).toEqual(['RE1', 'RB2a', 'RB2b', 'RB2', 'S3'])
})

test('turns flat runs into objects, keeping their direction', () => {
  expect(network.routeSpans[1].path).toEqual([
    { line: EASTERN, from: 1, to: 0 },
    { line: VIA_DORF, from: 0, to: 2 },
    { line: WESTERN, from: 0, to: 1 },
  ])
})

test('keeps a missing path and a missing stop as null', () => {
  expect(network.routeSpans[4]).toMatchObject({ path: null, stops: [HUBSTADT, null, KREUZ] })
})

describe('services on a section', () => {
  const section = (line: number, position: number) => network.lines[line].sections[position]

  test('has the route spans by their path and the routes by their coverage', () => {
    expect(section(VIA_DORF, 0)).toMatchObject({ routeSpans: [1], routes: [1] })
    expect(section(VIA_DORF, 1)).toMatchObject({ routeSpans: [1, 2], routes: [1] })
    expect(section(DIRECT, 0)).toMatchObject({ routeSpans: [0, 3], routes: [0, 2] })
    expect(section(EASTERN, 0)).toMatchObject({ routeSpans: [0, 1], routes: [0, 1] })
    expect(section(EASTERN, 1)).toMatchObject({ routeSpans: [0], routes: [0, 1] })
    expect(section(WESTERN, 0)).toMatchObject({ routeSpans: [0, 1], routes: [0, 1, 3] })
  })

  test('has a route span only once if its path uses the section twice', () => {
    const mainRouteSpans = {
      ...servicesFile.mainRouteSpans,
      path: [[EASTERN, 2, 0, EASTERN, 0, 1], null, null, null, null],
    }
    const { lines } = decode(networkFile, { ...servicesFile, mainRouteSpans })
    expect(lines[EASTERN].sections.map((s) => s.routeSpans)).toEqual([[0], [0]])
  })
})

test('leaves out the gaps in the coverage of a line', () => {
  const coverage = servicesFile.routes.coverage.with(0, [WESTERN, 0, 1, WESTERN, 2, 3])
  const nodes = networkFile.lines.nodes.with(WESTERN, [GABEL, KREUZ, HUBSTADT, WEST])
  const medianSecs = networkFile.lines.medianSecs.with(WESTERN, [1, 1, 1])
  const tripDays = networkFile.lines.tripDays.with(WESTERN, [1, 1, 1])
  const { lines } = decode(
    { ...networkFile, lines: { nodes, medianSecs, tripDays } },
    { ...servicesFile, routes: { ...servicesFile.routes, coverage } },
  )
  expect(lines[WESTERN].sections.map((section) => section.routes.includes(0))).toEqual([true, false, true])
})

test('rejects a node without coordinates', () => {
  const nodes = { ...networkFile.nodes, lat: networkFile.nodes.lat.with(DORF, null) }
  expect(() => decode({ ...networkFile, nodes }, servicesFile)).toThrow('no coordinates for Dorf')
})
