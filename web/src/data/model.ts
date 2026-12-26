import type { Point } from '../geo/project.ts'

/**
 * The network and the services on it, decoded from the data files. Nodes, lines, routes and route cores refer to each
 * other by their index in the arrays of `RegionalNetwork`, because names are not unique.
 */
export interface RegionalNetwork {
  nodes: NetworkNode[]
  lines: Line[]
  routes: Route[]
  routeCores: RouteCore[]
  /** In hub order, so by descending rank. */
  hubs: Hub[]
}

export interface NetworkNode {
  id: string
  name: string
  /** In kilometres, with y pointing south. */
  position: Point
  /** The number of line sections at this node in the whole network: 1 at a terminal, at least 3 at a junction. */
  sectionCount: number
}

export interface Line {
  nodes: number[]
  /** `sections[i]` connects `nodes[i]` and `nodes[i + 1]`. */
  sections: LineSection[]
}

export interface LineSection {
  medianSecs: number
  tripDays: number
  /** The route cores whose path uses this section, ascending and each once. */
  routeCores: number[]
  /** The routes whose coverage includes this section, ascending. */
  routes: number[]
}

/** A part of a line. `from` and `to` are positions on the line, not nodes; in a path, `from > to` is normal. */
export interface Run {
  line: number
  from: number
  to: number
}

export interface Route {
  id: string
  shortName: string
  type: number
  agency: string | null
  /** At most one run per line, with `from < to`. */
  coverage: Run[]
  routeCores: number[]
}

export interface RouteCore {
  route: number
  /** The short name of the route with the suffix of the route core, if it has one. */
  name: string
  tripDays: number
  /** The nodes of the typical stop sequence; null for a station that is not in the network. */
  stops: (number | null)[]
  /** Null if the pipeline found no path. */
  path: Run[] | null
}

export interface Hub {
  node: number
  rank: number
}
