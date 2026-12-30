import type { Point } from '../geo/project.ts'

/** Which of the two networks: both have the same format, but their routes and line sections are separate. */
export type NetworkKind = 'regional' | 'long-distance'

/**
 * The network and the routes on it, decoded from the data files. Nodes, lines, routes and route spans refer to each
 * other by their index in the arrays of `Network`, because names are not unique.
 */
export interface Network {
  nodes: NetworkNode[]
  lines: Line[]
  routes: Route[]
  routeSpans: RouteSpan[]
  /** In hub order, so by descending rank. */
  hubs: Hub[]
}

export interface NetworkNode {
  id: string
  name: string
  /** In kilometres, with y pointing south. */
  position: Point
  isInGermany: boolean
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
  /** The route spans whose path uses this section, ascending and each once. */
  routeSpans: number[]
  /** The routes whose regular coverage includes this section, ascending. */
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
  /**
   * The short name with the suffix that tells the route apart from its variants. Not unique: other regions can have it too.
   * To show it, use `displayName` or `nameInCategory`.
   */
  name: string
  type: number
  agency: string | null
  /** The regular coverage: disjoint runs with `from < to`, several per line if there is a gap. Can be empty. */
  coverage: Run[]
  routeSpans: number[]
}

export interface RouteSpan {
  route: number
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
