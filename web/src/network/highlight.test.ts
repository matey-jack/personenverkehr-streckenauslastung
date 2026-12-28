import { expect, test } from 'vitest'
import { decode } from '../data/decode.ts'
import type { Run } from '../data/model.ts'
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
  withDistance,
} from '../testing/smallNetwork.ts'
import { highlightRoute } from './highlight.ts'
import { selectNetwork } from './select.ts'

const RB2_NORTH = 1
const S3 = 3

const network = decode(networkFile, servicesFile)
/** The same with Ost and West so close that nothing is cut. */
const compact = withDistance(withDistance(network, OST, 100), WEST, -100)
const highlight = (route: number, hub: number, on = network) =>
  highlightRoute(on, route, selectNetwork(on, [hub]).ranges)

const pathsOfRb2 = [
  { line: VIA_DORF, from: 0, to: 2 },
  { line: EASTERN, from: 0, to: 1 },
  { line: WESTERN, from: 0, to: 1 },
]

test('separates the paths of the route spans from the rest of the coverage', () => {
  expect(highlight(RB2_NORTH, HUBSTADT, compact)).toEqual({
    paths: pathsOfRb2,
    coverage: [{ line: EASTERN, from: 1, to: 2 }],
    stations: new Set([GABEL, DORF, KREUZ, FELD, HUBSTADT, OST]),
  })
})

test('everything of a shown route is in the shown network, so all of it is highlighted', () => {
  const sectionsOf = (runs: Run[]) =>
    runs.flatMap(({ line, from, to }) => {
      const start = Math.min(from, to)
      return Array.from({ length: Math.abs(to - from) }, (_, i) => `${line}/${start + i}`)
    })
  for (const hub of [GABEL, HUBSTADT]) {
    const { routes, ranges } = selectNetwork(compact, [hub])
    const shown = new Set(sectionsOf(ranges))
    for (const route of routes) {
      const { paths, coverage } = highlightRoute(compact, route, ranges)
      const spans = compact.routeSpans.filter((span) => span.route === route)
      const all = [...compact.routes[route].coverage, ...spans.flatMap(({ path }) => path ?? [])]
      const highlighted = new Set(sectionsOf([...paths, ...coverage]))
      expect(highlighted).toEqual(new Set(sectionsOf(all)))
      expect([...highlighted].filter((section) => !shown.has(section))).toEqual([])
    }
  }
})

test('is cut where the shown network is', () => {
  expect(highlight(RB2_NORTH, HUBSTADT)).toMatchObject({ paths: pathsOfRb2, coverage: [] })
})

test('includes the paths of route spans that are not connected to the hub station', () => {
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
