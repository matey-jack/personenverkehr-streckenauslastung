import type { Line, LineSection, RegionalNetwork, Run } from '../data/model.ts'

/** How far from the selected hub stations a route is drawn, as the crow flies. */
export const MAX_HUB_DISTANCE_KM = 150

/** What is shown of the network for a set of selected hub stations. */
export interface ShownNetwork {
  /** The route cores stopping at one of the selected hub stations, ascending. */
  routeCores: number[]
  /** The parts of lines used by the paths of these route cores: disjoint, with `from < to`. */
  ranges: Run[]
  /** All stations on these parts, and the selected hub stations even if no path leads there; ascending. */
  stations: ShownStation[]
}

export interface ShownStation {
  node: number
  kind: StationKind
  /** Whether this is a hub station where a route core stops that is not shown yet, so that selecting it adds something. */
  addsRouteCores: boolean
}

/** A hub station can also be a junction or a terminal. */
export type StationKind = 'hub' | 'junction' | 'terminal' | 'stop'

export function selectNetwork(network: RegionalNetwork, selectedHubs: number[]): ShownNetwork {
  const routeCores = connectedRouteCores(network, new Set(selectedHubs))
  const shownCores = new Set(routeCores)
  const ranges = usedRanges(network, shownCores)
  const nodes = new Set(selectedHubs)
  for (const { line, from, to } of ranges) {
    for (const node of network.lines[line].nodes.slice(from, to + 1)) nodes.add(node)
  }
  const hubs = new Set(network.hubs.map((hub) => hub.node))
  const kindOf = (node: number): StationKind => {
    if (hubs.has(node)) return 'hub'
    const { sectionCount } = network.nodes[node]
    if (sectionCount >= 3) return 'junction'
    return sectionCount === 1 ? 'terminal' : 'stop'
  }
  const growing = new Set(network.routeCores.flatMap((core, i) => (shownCores.has(i) ? [] : core.stops)))
  const stations = [...nodes]
    .sort((a, b) => a - b)
    .map((node) => ({ node, kind: kindOf(node), addsRouteCores: hubs.has(node) && growing.has(node) }))
  return { routeCores, ranges, stations }
}

/** Passing a hub station without stopping doesn't count, hence the stops and not the path. */
function connectedRouteCores({ routeCores }: RegionalNetwork, hubs: Set<number>) {
  return [...routeCores.keys()].filter((core) => routeCores[core].stops.some((stop) => stop !== null && hubs.has(stop)))
}

function usedRanges({ lines }: RegionalNetwork, routeCores: Set<number>) {
  return rangesWhere(lines, (section) => section.routeCores.some((core) => routeCores.has(core)))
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
