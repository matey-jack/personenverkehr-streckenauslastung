import type { RegionalNetwork, Run } from '../data/model.ts'
import { compareNames } from './names.ts'

/** The names of what runs on some sections, in natural order. No name occurs twice, not even across the two lists. */
export interface Services {
  /** The route spans whose path uses one of the sections. */
  routeSpans: string[]
  /** The other routes whose regular coverage includes one of the sections. */
  otherRoutes: string[]
}

export function servicesOn({ lines, routes, routeSpans }: RegionalNetwork, { line, from, to }: Run): Services {
  const sections = lines[line].sections.slice(from, to)
  const spans = [...new Set(sections.flatMap((section) => section.routeSpans))]
  const routesOfSpans = new Set(spans.map((span) => routeSpans[span].route))
  const others = sections.flatMap((section) => section.routes).filter((route) => !routesOfSpans.has(route))

  const spanNames = new Set(spans.map((span) => routeSpans[span].name))
  const otherNames = new Set(others.map((route) => routes[route].shortName).filter((name) => !spanNames.has(name)))
  return { routeSpans: [...spanNames].sort(compareNames), otherRoutes: [...otherNames].sort(compareNames) }
}
