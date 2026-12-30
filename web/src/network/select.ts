import type { Line, LineSection, Network, NetworkNode, Run } from '../data/model.ts'

/** How far from the selected hub stations a route is drawn, as the crow flies. */
export const MAX_HUB_DISTANCE_KM = 150

/**
 * The agencies whose routes are not shown for Germany, see `LongDistanceNetwork.md`, "Detail decisions". By agency,
 * because the short name DRF of the European Sleeper is also that of a route of WESTbahn.
 */
const AGENCIES_NOT_IN_GERMANY = ['European Sleeper']

/** What is shown of the network for a set of routes. */
export interface ShownNetwork {
  /** Ascending. */
  routes: number[]
  /**
   * The parts of lines in the regular coverage of these routes or on the paths of any of their route spans, as far as
   * they are in the shown area: disjoint, with `from < to`.
   */
  ranges: Run[]
  /** All stations on these parts, and the selected hub stations even if no line is shown there; ascending. */
  stations: ShownStation[]
}

export interface ShownStation {
  node: number
  kind: StationKind
  /** Whether this is a hub station where a route span of a route stops that is not shown yet. */
  addsRoute: boolean
}

/** A hub station can also be a junction or a terminal. It is told apart only where hub stations can be selected. */
export type StationKind = 'hub' | 'junction' | 'terminal' | 'stopping-station'

/** Whether a line section between these two nodes is in the shown area. */
type InArea = (a: NetworkNode, b: NetworkNode) => boolean

/**
 * What to show for the given routes.
 * @param selectedHubs limits it to their surroundings. Without them, everything is shown, and hub stations are stations
 *   like any other.
 */
export function selectNetwork(network: Network, routes: number[], selectedHubs?: number[]): ShownNetwork {
  return selectInArea(network, routes, selectedHubs ? nearHubs(network, selectedHubs) : () => true, selectedHubs)
}

/**
 * The part of the network for Germany: the route spans whose path has at least one line section with both ends there, the
 * routes with such a route span, and their line sections with at least one end there. The regular coverage doesn't make
 * a route part of it, but is shown for the routes that are. The `AGENCIES_NOT_IN_GERMANY` are left out.
 * @returns also the `network` without the other routes and route spans on its line sections and routes, so that nothing
 *   derived from it has them. All indexes stay the same.
 */
export function selectGermany(network: Network): { network: Network; shown: ShownNetwork } {
  const { nodes, routes, routeSpans } = network
  const isLeftOut = (span: number) => AGENCIES_NOT_IN_GERMANY.includes(routes[routeSpans[span].route].agency ?? '')
  const spans = new Set(
    network.lines.flatMap((line) =>
      line.sections
        .filter((_, i) => nodes[line.nodes[i]].isInGermany && nodes[line.nodes[i + 1]].isInGermany)
        .flatMap((section) => section.routeSpans)
        .filter((span) => !isLeftOut(span)),
    ),
  )
  const shownRoutes = new Set([...spans].map((span) => routeSpans[span].route))
  const german: Network = {
    ...network,
    routes: network.routes.map((route) => ({
      ...route,
      routeSpans: route.routeSpans.filter((span) => spans.has(span)),
    })),
    lines: network.lines.map((line) => ({
      ...line,
      sections: line.sections.map((section) => ({
        ...section,
        routeSpans: section.routeSpans.filter((span) => spans.has(span)),
        routes: section.routes.filter((route) => shownRoutes.has(route)),
      })),
    })),
  }
  return {
    network: german,
    shown: selectInArea(german, [...shownRoutes], (a, b) => a.isInGermany || b.isInGermany),
  }
}

function selectInArea(network: Network, routes: number[], inArea: InArea, selectedHubs?: number[]): ShownNetwork {
  const shownRoutes = new Set(routes)
  const ranges = usedRanges(network, shownRoutes, inArea)
  const nodes = new Set(selectedHubs ?? [])
  for (const { line, from, to } of ranges) {
    for (const node of network.lines[line].nodes.slice(from, to + 1)) nodes.add(node)
  }
  const hubs = new Set(selectedHubs ? network.hubs.map((hub) => hub.node) : [])
  const kindOf = (node: number): StationKind => {
    if (hubs.has(node)) return 'hub'
    const { sectionCount } = network.nodes[node]
    if (sectionCount >= 3) return 'junction'
    return sectionCount === 1 ? 'terminal' : 'stopping-station'
  }
  const growing = new Set(network.routeSpans.flatMap(({ route, stops }) => (shownRoutes.has(route) ? [] : stops)))
  const stations = [...nodes]
    .sort((a, b) => a - b)
    .map((node) => ({ node, kind: kindOf(node), addsRoute: hubs.has(node) && growing.has(node) }))
  return { routes: [...shownRoutes].sort((a, b) => a - b), ranges, stations }
}

/**
 * The routes with a route span stopping at one of the hub stations, ascending. Passing a hub station without stopping
 * doesn't count, hence the stops and not the path.
 */
export function connectedRoutes({ routeSpans }: Network, hubs: number[]): number[] {
  const connected = routeSpans.filter(({ stops }) => stops.some((stop) => stop !== null && hubs.includes(stop)))
  return [...new Set(connected.map(({ route }) => route))].sort((a, b) => a - b)
}

/** A section is left out if one of its ends is too far from all selected hub stations. */
function nearHubs({ nodes }: Network, selectedHubs: number[]): InArea {
  const isNear = ({ position: { x, y } }: NetworkNode) =>
    selectedHubs.some((hub) => {
      const { position } = nodes[hub]
      return Math.hypot(position.x - x, position.y - y) <= MAX_HUB_DISTANCE_KM
    })
  return (a, b) => isNear(a) && isNear(b)
}

function usedRanges({ nodes, lines, routeSpans }: Network, shownRoutes: Set<number>, inArea: InArea) {
  const isUsed = (section: LineSection) =>
    section.routes.some((route) => shownRoutes.has(route)) ||
    section.routeSpans.some((span) => shownRoutes.has(routeSpans[span].route))
  return rangesWhere(
    lines,
    (section, line, i) => isUsed(section) && inArea(nodes[lines[line].nodes[i]], nodes[lines[line].nodes[i + 1]]),
  )
}

/** The longest possible ranges of sections that fulfil the condition. */
export function rangesWhere(lines: Line[], condition: (section: LineSection, line: number, i: number) => boolean) {
  const ranges: Run[] = []
  lines.forEach(({ sections }, line) => {
    let current: Run | null = null
    sections.forEach((section, i) => {
      if (!condition(section, line, i)) {
        current = null
      } else if (current) {
        current.to = i + 1
      } else {
        current = { line, from: i, to: i + 1 }
        ranges.push(current)
      }
    })
  })
  return ranges
}
