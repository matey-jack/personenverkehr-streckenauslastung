import type { RegionalNetwork, Run } from '../data/model.ts'
import { rangesWhere } from './select.ts'

/** So many route spans of a route get a color of their own. The others are drawn like the rest of the regular coverage. */
export const MAX_COLORED_SPANS = 4

/** Where a highlighted route runs within the shown network. */
export interface Highlight {
  /** The route spans with a color of their own, at most `MAX_COLORED_SPANS`. The primary one is the first, if it has a path. */
  coloredSpans: number[]
  /** The line sections on their paths, including those of route spans not connected to a selected hub station. */
  paths: PathSection[]
  /** The rest of its regular coverage and of the paths of its route spans: disjoint, with `from < to`. */
  coverage: Run[]
  /** All stations on these sections. */
  stations: Set<number>
}

/** A line section on the path of at least one of the colored route spans. */
export interface PathSection {
  line: number
  /** The section connects the positions `i` and `i + 1` on the line. */
  i: number
  /** Which of the `coloredSpans` use it, as positions in that list, ascending. */
  colors: number[]
  /**
   * Whether the route runs from `i + 1` to `i`. Which direction of the route this refers to is arbitrary, but the same
   * wherever its route spans overlap, so that they can be drawn side by side in the same order from line to line.
   */
  reversed: boolean
}

/** The shown ranges have everything of a shown route, except for what is too far from the selected hub stations. */
export function highlightRoute(network: RegionalNetwork, route: number, shownRanges: Run[]): Highlight {
  const { lines, routes, routeSpans } = network
  const coloredSpans = routes[route].routeSpans
    .filter((span) => routeSpans[span].path !== null)
    .slice(0, MAX_COLORED_SPANS)
  const reversed = reversedSections(coloredSpans.map((span) => routeSpans[span].path ?? []))
  const colorsOf = (spans: number[]) => [...coloredSpans.keys()].filter((color) => spans.includes(coloredSpans[color]))

  const paths = shownRanges.flatMap(({ line, from, to }) =>
    lines[line].sections.slice(from, to).flatMap((section, offset) => {
      const i = from + offset
      const colors = colorsOf(section.routeSpans)
      return colors.length > 0 ? [{ line, i, colors, reversed: reversed.get(keyOf(line, i)) ?? false }] : []
    }),
  )
  const isShown = (line: number, i: number) =>
    shownRanges.some((range) => range.line === line && range.from <= i && i < range.to)
  const coverage = rangesWhere(
    lines,
    (section, line, i) =>
      (section.routes.includes(route) || section.routeSpans.some((span) => routeSpans[span].route === route)) &&
      colorsOf(section.routeSpans).length === 0 &&
      isShown(line, i),
  )
  const stations = new Set([
    ...paths.flatMap(({ line, i }) => lines[line].nodes.slice(i, i + 2)),
    ...coverage.flatMap(({ line, from, to }) => lines[line].nodes.slice(from, to + 1)),
  ])
  return { coloredSpans, paths, coverage, stations }
}

const keyOf = (line: number, i: number) => `${line}/${i}`

/**
 * For each section on the paths, whether the route uses it against the direction of the line. The pipeline
 * gives the route spans a consistent direction by their common stops, but paths can overlap without any. If two paths
 * run in opposite directions, one of them is turned around.
 */
function reversedSections(paths: Run[][]) {
  const reversed = new Map<string, boolean>()
  for (const path of paths) {
    const steps = path.flatMap(({ line, from, to }) =>
      Array.from({ length: Math.abs(to - from) }, (_, k) => ({
        key: keyOf(line, from < to ? from + k : from - k - 1),
        backwards: from > to,
      })),
    )
    const known = steps.filter(({ key }) => reversed.has(key))
    const opposite = known.filter(({ key, backwards }) => reversed.get(key) !== backwards)
    const turn = opposite.length > known.length / 2
    for (const { key, backwards } of steps) {
      if (!reversed.has(key)) reversed.set(key, backwards !== turn)
    }
  }
  return reversed
}
