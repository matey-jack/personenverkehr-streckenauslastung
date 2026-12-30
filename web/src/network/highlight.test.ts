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
  routesFile,
  selectAround,
  VIA_DORF,
  WEST,
  WESTERN,
  withDistance,
} from '../testing/smallNetwork.ts'
import { highlightRoute, hopsAt, MAX_COLORED_SPANS, type PathSection, type Place } from './highlight.ts'

const RB2_NORTH = 1
const S3 = 3

const network = decode(networkFile, routesFile)
/** The same with Ost and West so close that nothing is cut. */
const compact = withDistance(withDistance(network, OST, 100), WEST, -100)
const highlight = (route: number, hub: number, on = network) =>
  highlightRoute(on, route, selectAround(on, [hub]).ranges)

/** The network with these paths as the only route spans, all of RB2a. */
const withPaths = (...path: number[][]) =>
  decode(networkFile, {
    ...routesFile,
    mainRouteSpans: {
      route: path.map(() => RB2_NORTH),
      tripDays: path.map(() => 100),
      stops: path.map(() => [HUBSTADT]),
      path,
    },
  })

// The second route span runs only from Dorf to Kreuz.
const pathsOfRb2: PathSection[] = [
  { line: VIA_DORF, i: 0, colors: [0], reversed: false },
  { line: VIA_DORF, i: 1, colors: [0, 1], reversed: false },
  { line: EASTERN, i: 0, colors: [0], reversed: true },
  { line: WESTERN, i: 0, colors: [0], reversed: false },
]

test('separates the paths of the route spans from the rest of the coverage', () => {
  expect(highlight(RB2_NORTH, HUBSTADT, compact)).toEqual({
    coloredSpans: [1, 2],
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
    const { routes, ranges } = selectAround(compact, [hub])
    const shown = new Set(sectionsOf(ranges))
    for (const route of routes) {
      const { paths, coverage } = highlightRoute(compact, route, ranges)
      const spans = compact.routeSpans.filter((span) => span.route === route)
      const all = [...compact.routes[route].coverage, ...spans.flatMap(({ path }) => path ?? [])]
      const highlighted = new Set([...paths.map(({ line, i }) => `${line}/${i}`), ...sectionsOf(coverage)])
      expect(highlighted).toEqual(new Set(sectionsOf(all)))
      expect([...highlighted].filter((section) => !shown.has(section))).toEqual([])
    }
  }
})

test('is cut where the shown network is', () => {
  expect(highlight(RB2_NORTH, HUBSTADT)).toMatchObject({ paths: pathsOfRb2, coverage: [] })
})

test('includes the paths of route spans that are not connected to the hub station', () => {
  // The second route span stops only at Gabel.
  const on = withPaths([WESTERN, 0, 1], [DIRECT, 0, 1])
  const spans = on.routeSpans.with(1, { ...on.routeSpans[1], stops: [GABEL] })
  expect(highlight(RB2_NORTH, HUBSTADT, { ...on, routeSpans: spans }).paths).toContainEqual({
    line: DIRECT,
    i: 0,
    colors: [1],
    reversed: false,
  })
})

test('only the first route spans have a color, the paths of the others are drawn like the coverage', () => {
  const western = Array.from({ length: MAX_COLORED_SPANS }, () => [WESTERN, 0, 1])
  const { coloredSpans, paths, coverage } = highlight(RB2_NORTH, HUBSTADT, withPaths(...western, [DIRECT, 0, 1]))
  const colors = [...western.keys()]
  expect(coloredSpans).toEqual(colors)
  expect(paths).toEqual([{ line: WESTERN, i: 0, colors, reversed: false }])
  expect(coverage).toContainEqual({ line: DIRECT, from: 0, to: 1 })
})

test('has the same direction where route spans overlap, even if their paths run in opposite directions', () => {
  // From Gabel to Hubstadt, and from Hubstadt to Feld.
  const on = withPaths([VIA_DORF, 0, 2, WESTERN, 0, 1], [WESTERN, 1, 0, VIA_DORF, 2, 0, EASTERN, 0, 1])
  expect(highlight(RB2_NORTH, HUBSTADT, on).paths).toEqual([
    { line: VIA_DORF, i: 0, colors: [0, 1], reversed: false },
    { line: VIA_DORF, i: 1, colors: [0, 1], reversed: false },
    { line: EASTERN, i: 0, colors: [1], reversed: true },
    { line: WESTERN, i: 0, colors: [0, 1], reversed: false },
  ])
})

test('with a selected route span, only this one is colored, and only the stations on its path are highlighted', () => {
  const { ranges } = selectAround(compact, [HUBSTADT])
  const { selected, ...rest } = highlightRoute(compact, RB2_NORTH, ranges, 2)
  expect(rest).toEqual({
    coloredSpans: [2],
    paths: [{ line: VIA_DORF, i: 1, colors: [0], reversed: false }],
    coverage: [
      { line: VIA_DORF, from: 0, to: 1 },
      { line: EASTERN, from: 0, to: 2 },
      { line: WESTERN, from: 0, to: 1 },
    ],
    stations: new Set([DORF, KREUZ]),
  })
  expect(selected?.stops).toEqual(new Set([DORF, KREUZ]))
  expect(selected?.hops).toHaveLength(1)
})

test('finds the hop of the selected route span on a line section or at a passed station', () => {
  // RE1 passes Gabel and Kreuz between Ost and Hubstadt.
  const { selected } = highlightRoute(compact, 0, selectAround(compact, [HUBSTADT]).ranges, 0)
  const endsAt = (place: Place) => hopsAt(selected, place).map(({ from, to }) => [from, to])
  expect(endsAt({ sections: { line: DIRECT, from: 0, to: 1 } })).toEqual([[OST, HUBSTADT]])
  expect(endsAt({ sections: { line: WESTERN, from: 1, to: 2 } })).toEqual([[HUBSTADT, WEST]])
  expect(endsAt({ sections: { line: VIA_DORF, from: 0, to: 1 } })).toEqual([])
  expect(endsAt({ node: KREUZ })).toEqual([[OST, HUBSTADT]])
  expect(endsAt({ node: HUBSTADT })).toEqual([])
  expect(hopsAt(undefined, { node: KREUZ })).toEqual([])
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
    coloredSpans: [],
    paths: [],
    coverage: [{ line: WESTERN, from: 0, to: 1 }],
    stations: new Set([KREUZ, HUBSTADT]),
  })
})
