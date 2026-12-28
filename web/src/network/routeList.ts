import type { RegionalNetwork } from '../data/model.ts'
import { compareNames } from './names.ts'

/** An entry of the list of the shown routes. */
export interface ListedRoute {
  route: number
  name: string
  agency: string | null
  /** The end stations of each of its route spans, the primary one first. */
  ends: string[]
}

/** The routes of the route spans in the natural order of their names. */
export function listRoutes({ nodes, routes, routeSpans }: RegionalNetwork, shownSpans: number[]): ListedRoute[] {
  const shownRoutes = [...new Set(shownSpans.map((span) => routeSpans[span].route))]
  const nameOf = (stop: number | null | undefined) => (stop == null ? '?' : nodes[stop].name)
  const endsOf = (route: number) =>
    routes[route].routeSpans.map((span) => {
      const { stops } = routeSpans[span]
      return `${nameOf(stops[0])} – ${nameOf(stops.at(-1))}`
    })
  return shownRoutes
    .map((route) => {
      const { name, agency } = routes[route]
      return { route, name, agency, ends: endsOf(route) }
    })
    .sort((a, b) => compareNames(a.name, b.name) || compareNames(a.ends.join(), b.ends.join()))
}
