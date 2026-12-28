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
  servicesFile,
  VIA_DORF,
  WEST,
  WESTERN,
} from '../testing/smallNetwork.ts'
import { highlightRoute } from './highlight.ts'
import { selectNetwork } from './select.ts'

const RB2_NORTH = 1
const S3 = 3

const network = decode(networkFile, servicesFile)
const highlight = (route: number, hub: number, on = network) =>
  highlightRoute(on, route, [hub], selectNetwork(on, [hub]).ranges)

const pathsOfRb2 = [
  { line: VIA_DORF, from: 0, to: 2 },
  { line: EASTERN, from: 0, to: 1 },
  { line: WESTERN, from: 0, to: 1 },
]

test('separates the paths of the route spans from the rest of the coverage', () => {
  // The coverage up to Ost is far away, but shown because of RE1.
  expect(highlight(RB2_NORTH, HUBSTADT)).toEqual({
    paths: pathsOfRb2,
    coverage: [{ line: EASTERN, from: 1, to: 2 }],
    stations: new Set([GABEL, DORF, KREUZ, FELD, HUBSTADT, OST]),
  })
})

test('leaves the shown network only up to the distance', () => {
  expect(highlight(RB2_NORTH, GABEL)).toMatchObject({ paths: pathsOfRb2, coverage: [] })

  const { x, y } = network.nodes[FELD].position
  const nodes = network.nodes.with(OST, { ...network.nodes[OST], position: { x: x + 50, y } })
  expect(highlight(RB2_NORTH, GABEL, { ...network, nodes }).coverage).toEqual([{ line: EASTERN, from: 1, to: 2 }])
})

test('includes the paths of route spans that are not shown', () => {
  const routeSpans = network.routeSpans.with(3, { ...network.routeSpans[3], route: RB2_NORTH })
  // This route span does not stop at Hubstadt; without RE1, nothing else would show its line.
  const without = { ...network, routeSpans: routeSpans.with(0, { ...routeSpans[0], stops: [OST, WEST] }) }
  expect(highlight(RB2_NORTH, HUBSTADT, without).paths).toContainEqual({ line: DIRECT, from: 0, to: 1 })
})

test('a route without regular coverage has only the paths of its route spans', () => {
  const lines = network.lines.map((line) => ({
    ...line,
    sections: line.sections.map((section) => ({ ...section, routes: [] })),
  }))
  expect(highlight(RB2_NORTH, HUBSTADT, { ...network, lines })).toMatchObject({ paths: pathsOfRb2, coverage: [] })
})

test('a route whose route span has no path has only its coverage', () => {
  expect(highlight(S3, HUBSTADT)).toEqual({
    paths: [],
    coverage: [{ line: WESTERN, from: 0, to: 1 }],
    stations: new Set([KREUZ, HUBSTADT]),
  })
})
