import type { Network, Run } from '../data/model.ts'
import { compareNames, displayName } from './names.ts'

/** The names of the routes running on some sections, in natural order. No name occurs twice, not even across the two lists. */
export interface RoutesOnSections {
  /** The routes with a route span whose path uses one of the sections. */
  routesOfSpans: string[]
  /** The other routes whose regular coverage includes one of the sections. */
  otherRoutes: string[]
}

export function routesOn({ lines, routes, routeSpans }: Network, { line, from, to }: Run): RoutesOnSections {
  const sections = lines[line].sections.slice(from, to)
  const routesOfSpans = new Set(sections.flatMap((section) => section.routeSpans).map((span) => routeSpans[span].route))
  const others = sections.flatMap((section) => section.routes).filter((route) => !routesOfSpans.has(route))

  const spanNames = new Set([...routesOfSpans].map((route) => displayName(routes[route])))
  const otherNames = new Set(others.map((route) => displayName(routes[route])).filter((name) => !spanNames.has(name)))
  return { routesOfSpans: [...spanNames].sort(compareNames), otherRoutes: [...otherNames].sort(compareNames) }
}
