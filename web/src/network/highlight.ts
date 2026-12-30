import type { Network, Run } from '../data/model.ts'
import { type HopPath, hopPaths } from './hops.ts'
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
  /** All stations on these sections. With a selected route span, only those on its path. */
  stations: Set<number>
  /** Only if a single route span is selected and has a path. */
  selected?: SelectedSpan
}

/** Where the selected route span stops, and how it gets from one stop to the next. */
export interface SelectedSpan {
  /** The stations of its typical stop sequence. All others on its path are passed. */
  stops: Set<number>
  hops: HopPath[]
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

/**
 * The shown ranges have everything of a shown route, except for what is too far from the selected hub stations.
 * @param selectedSpan the only route span of the route to be colored; its others are drawn like the rest of the coverage
 */
export function highlightRoute(
  network: Network,
  route: number,
  shownRanges: Run[],
  selectedSpan: number | null = null,
): Highlight {
  const { lines, routes, routeSpans } = network
  const coloredSpans = (selectedSpan === null ? routes[route].routeSpans : [selectedSpan])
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
    ...(selectedSpan === null ? coverage : []).flatMap(({ line, from, to }) => lines[line].nodes.slice(from, to + 1)),
  ])
  if (selectedSpan === null || coloredSpans.length === 0) return { coloredSpans, paths, coverage, stations }
  const stops = new Set(routeSpans[selectedSpan].stops.filter((stop) => stop !== null))
  return { coloredSpans, paths, coverage, stations, selected: { stops, hops: hopPaths(network, selectedSpan) } }
}

/** Something in the graph that the mouse can be over: a part of a line, or a station. */
export type Place = { sections: Run } | { node: number }

/**
 * The hops of the selected route span at this place, if it is not one of its stops: usually one, but the route span can
 * use a line section twice.
 */
export function hopsAt(selected: SelectedSpan | undefined, place: Place): HopPath[] {
  if (!selected) return []
  if ('node' in place) {
    return selected.stops.has(place.node) ? [] : selected.hops.filter(({ passed }) => passed.includes(place.node))
  }
  const { line, from, to } = place.sections
  return selected.hops.filter((hop) => hop.sections.some(({ line: l, i }) => l === line && from <= i && i < to))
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
