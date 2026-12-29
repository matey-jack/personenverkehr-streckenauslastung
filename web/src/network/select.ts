import type { Line, LineSection, RegionalNetwork, Run } from '../data/model.ts'

/** How far from the selected hub stations a route is drawn, as the crow flies. */
export const MAX_HUB_DISTANCE_KM = 150

/** What is shown of the network for a set of selected hub stations. */
export interface ShownNetwork {
  /** The routes with a route span stopping at one of the selected hub stations, ascending. */
  routes: number[]
  /**
   * The parts of lines in the regular coverage of these routes or on the paths of any of their route spans, as far as
   * they are within `MAX_HUB_DISTANCE_KM`: disjoint, with `from < to`.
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

/** A hub station can also be a junction or a terminal. */
export type StationKind = 'hub' | 'junction' | 'terminal' | 'stopping-station'

export function selectNetwork(network: RegionalNetwork, selectedHubs: number[]): ShownNetwork {
  const shownRoutes = connectedRoutes(network, new Set(selectedHubs))
  const ranges = usedRanges(network, shownRoutes, selectedHubs)
  const nodes = new Set(selectedHubs)
  for (const { line, from, to } of ranges) {
    for (const node of network.lines[line].nodes.slice(from, to + 1)) nodes.add(node)
  }
  const hubs = new Set(network.hubs.map((hub) => hub.node))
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

/** Passing a hub station without stopping doesn't count, hence the stops and not the path. */
function connectedRoutes({ routeSpans }: RegionalNetwork, hubs: Set<number>) {
  const connected = routeSpans.filter(({ stops }) => stops.some((stop) => stop !== null && hubs.has(stop)))
  return new Set(connected.map(({ route }) => route))
}

/** A section is left out if one of its ends is too far from all selected hub stations. */
function usedRanges({ nodes, lines, routeSpans }: RegionalNetwork, shownRoutes: Set<number>, selectedHubs: number[]) {
  const isNear = (node: number) => {
    const { x, y } = nodes[node].position
    return selectedHubs.some((hub) => {
      const { position } = nodes[hub]
      return Math.hypot(position.x - x, position.y - y) <= MAX_HUB_DISTANCE_KM
    })
  }
  const isUsed = (section: LineSection) =>
    section.routes.some((route) => shownRoutes.has(route)) ||
    section.routeSpans.some((span) => shownRoutes.has(routeSpans[span].route))
  return rangesWhere(
    lines,
    (section, line, i) => isUsed(section) && isNear(lines[line].nodes[i]) && isNear(lines[line].nodes[i + 1]),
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
