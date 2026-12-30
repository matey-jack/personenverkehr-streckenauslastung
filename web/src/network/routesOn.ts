import type { Network, Run } from '../data/model.ts'
import { compareNames, displayName } from './names.ts'

export interface NamedRoute {
  route: number
  /** As shown, see `displayName`. Not unique. */
  name: string
}

/** The routes running on some sections, each in only one of the two lists, in the natural order of their names. */
export interface RoutesOnSections {
  /** The routes with a route span whose path uses one of the sections. */
  routesOfSpans: NamedRoute[]
  /** The other routes whose regular coverage includes one of the sections. */
  otherRoutes: NamedRoute[]
}

export function routesOn({ lines, routes, routeSpans }: Network, { line, from, to }: Run): RoutesOnSections {
  const sections = lines[line].sections.slice(from, to)
  const ofSpans = new Set(sections.flatMap((section) => section.routeSpans).map((span) => routeSpans[span].route))
  const others = new Set(sections.flatMap((section) => section.routes).filter((route) => !ofSpans.has(route)))
  const named = (indexes: Set<number>) =>
    [...indexes]
      .map((route) => ({ route, name: displayName(routes[route]) }))
      .sort((a, b) => compareNames(a.name, b.name) || a.route - b.route)
  return { routesOfSpans: named(ofSpans), otherRoutes: named(others) }
}

/** The first route span of the route whose path uses one of the sections, else its first one. Null if it has none. */
export function routeSpanOn({ lines, routes }: Network, route: number, { line, from, to }: Run): number | null {
  const used = new Set(lines[line].sections.slice(from, to).flatMap((section) => section.routeSpans))
  const { routeSpans } = routes[route]
  return routeSpans.find((span) => used.has(span)) ?? routeSpans[0] ?? null
}
