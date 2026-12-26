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
  expect(network.routes[1]).toMatchObject({ id: 'rb2-north', shortName: 'RB2', agency: 'Nordbahn', routeCores: [1, 2] })
  expect(network.hubs).toEqual([
    { node: HUBSTADT, rank: 3 },
    { node: GABEL, rank: 2 },
  ])
})

test('names route cores with their suffix', () => {
  expect(network.routeCores.map((core) => core.name)).toEqual(['RE1', 'RB2a', 'RB2b', 'RB2', 'S3'])
})

test('turns flat runs into objects, keeping their direction', () => {
  expect(network.routeCores[1].path).toEqual([
    { line: EASTERN, from: 1, to: 0 },
    { line: VIA_DORF, from: 0, to: 2 },
    { line: WESTERN, from: 0, to: 1 },
  ])
})

test('keeps a missing path and a missing stop as null', () => {
  expect(network.routeCores[4]).toMatchObject({ path: null, stops: [HUBSTADT, null, KREUZ] })
})

describe('services on a section', () => {
  const section = (line: number, position: number) => network.lines[line].sections[position]

  test('has the route cores by their path and the routes by their coverage', () => {
    expect(section(VIA_DORF, 0)).toMatchObject({ routeCores: [1], routes: [1] })
    expect(section(VIA_DORF, 1)).toMatchObject({ routeCores: [1, 2], routes: [1] })
    expect(section(DIRECT, 0)).toMatchObject({ routeCores: [0, 3], routes: [0, 2] })
    expect(section(EASTERN, 0)).toMatchObject({ routeCores: [0, 1], routes: [0, 1] })
    expect(section(EASTERN, 1)).toMatchObject({ routeCores: [0], routes: [0, 1] })
    expect(section(WESTERN, 0)).toMatchObject({ routeCores: [0, 1], routes: [0, 1, 3] })
  })

  test('has a route core only once if its path uses the section twice', () => {
    const routeCores = { ...servicesFile.routeCores, path: [[EASTERN, 2, 0, EASTERN, 0, 1], null, null, null, null] }
    const { lines } = decode(networkFile, { ...servicesFile, routeCores })
    expect(lines[EASTERN].sections.map((s) => s.routeCores)).toEqual([[0], [0]])
  })
})

test('rejects a node without coordinates', () => {
  const nodes = { ...networkFile.nodes, lat: networkFile.nodes.lat.with(DORF, null) }
  expect(() => decode({ ...networkFile, nodes }, servicesFile)).toThrow('no coordinates for Dorf')
})
