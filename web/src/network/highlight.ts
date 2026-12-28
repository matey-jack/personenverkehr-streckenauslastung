import type { RegionalNetwork, Run } from '../data/model.ts'
import { MAX_HUB_DISTANCE_KM, rangesWhere } from './select.ts'

/** Where a highlighted route runs. The ranges are disjoint, with `from < to`, and can leave the shown network. */
export interface Highlight {
  /** Used by the paths of its route spans, including those that are not connected to a selected hub station. */
  paths: Run[]
  /** The rest of its regular coverage. */
  coverage: Run[]
  /** All stations on these ranges. */
  stations: Set<number>
}

/** Outside of the shown ranges, the route is cut at `MAX_HUB_DISTANCE_KM` from the selected hub stations. */
export function highlightRoute(
  network: RegionalNetwork,
  route: number,
  selectedHubs: number[],
  shownRanges: Run[],
): Highlight {
  const { nodes, lines, routeSpans } = network
  const isNear = (node: number) => {
    const { x, y } = nodes[node].position
    return selectedHubs.some((hub) => {
      const { position } = nodes[hub]
      return Math.hypot(position.x - x, position.y - y) <= MAX_HUB_DISTANCE_KM
    })
  }
  const isDrawn = (line: number, i: number) =>
    shownRanges.some((range) => range.line === line && range.from <= i && i < range.to) ||
    (isNear(lines[line].nodes[i]) && isNear(lines[line].nodes[i + 1]))
  const onPath = (spans: number[]) => spans.some((span) => routeSpans[span].route === route)

  const paths = rangesWhere(lines, (section, line, i) => onPath(section.routeSpans) && isDrawn(line, i))
  const coverage = rangesWhere(
    lines,
    (section, line, i) => section.routes.includes(route) && !onPath(section.routeSpans) && isDrawn(line, i),
  )
  const stations = new Set(
    [...paths, ...coverage].flatMap(({ line, from, to }) => lines[line].nodes.slice(from, to + 1)),
  )
  return { paths, coverage, stations }
}
