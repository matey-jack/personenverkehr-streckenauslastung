import type { RegionalNetwork, Run } from '../data/model.ts'
import { rangesWhere } from './select.ts'

/** Where a highlighted route runs within the shown network. The ranges are disjoint, with `from < to`. */
export interface Highlight {
  /** Used by the paths of its route spans, including those that are not connected to a selected hub station. */
  paths: Run[]
  /** The rest of its regular coverage. */
  coverage: Run[]
  /** All stations on these ranges. */
  stations: Set<number>
}

/** The shown ranges have everything of a shown route, except for what is too far from the selected hub stations. */
export function highlightRoute(network: RegionalNetwork, route: number, shownRanges: Run[]): Highlight {
  const { lines, routeSpans } = network
  const isShown = (line: number, i: number) =>
    shownRanges.some((range) => range.line === line && range.from <= i && i < range.to)
  const onPath = (spans: number[]) => spans.some((span) => routeSpans[span].route === route)

  const paths = rangesWhere(lines, (section, line, i) => onPath(section.routeSpans) && isShown(line, i))
  const coverage = rangesWhere(
    lines,
    (section, line, i) => section.routes.includes(route) && !onPath(section.routeSpans) && isShown(line, i),
  )
  const stations = new Set(
    [...paths, ...coverage].flatMap(({ line, from, to }) => lines[line].nodes.slice(from, to + 1)),
  )
  return { paths, coverage, stations }
}
