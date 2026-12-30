import type { Network, Run } from '../data/model.ts'
import { compareNames, displayName } from './names.ts'

/** A name with all routes on the sections that have it, because names are not unique. */
export interface NamedRoutes {
  /** As shown, see `displayName`. */
  name: string
  /** Those with a route span on the sections come first. */
  routes: number[]
}

/** The routes running on some sections, in natural order. No name occurs twice, not even across the two lists. */
export interface RoutesOnSections {
  /** The names of the routes with a route span whose path uses one of the sections. */
  routesOfSpans: NamedRoutes[]
  /** The names of only other routes, whose regular coverage includes one of the sections. */
  otherRoutes: NamedRoutes[]
}

export function routesOn({ lines, routes, routeSpans }: Network, { line, from, to }: Run): RoutesOnSections {
  const sections = lines[line].sections.slice(from, to)
  const ofSpans = new Set(sections.flatMap((section) => section.routeSpans).map((span) => routeSpans[span].route))
  const byName = new Map<string, number[]>()
  for (const route of new Set([...ofSpans, ...sections.flatMap((section) => section.routes)])) {
    const name = displayName(routes[route])
    byName.set(name, [...(byName.get(name) ?? []), route])
  }
  const named = [...byName].map(([name, routes]) => ({ name, routes })).sort((a, b) => compareNames(a.name, b.name))
  const hasSpan = ({ routes }: NamedRoutes) => ofSpans.has(routes[0])
  return { routesOfSpans: named.filter(hasSpan), otherRoutes: named.filter((entry) => !hasSpan(entry)) }
}

/** The first route span of the route whose path uses one of the sections, else its first one. Null if it has none. */
export function routeSpanOn({ lines, routes }: Network, route: number, { line, from, to }: Run): number | null {
  const used = new Set(lines[line].sections.slice(from, to).flatMap((section) => section.routeSpans))
  const { routeSpans } = routes[route]
  return routeSpans.find((span) => used.has(span)) ?? routeSpans[0] ?? null
}
