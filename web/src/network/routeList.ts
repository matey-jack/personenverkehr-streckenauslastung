import type { RegionalNetwork } from '../data/model.ts'
import { compareNames } from './names.ts'

/** An entry of the list of the shown routes. */
export interface ListedRoute {
  route: number
  shortName: string
  agency: string | null
  /** The end stations of each of its route spans, if another listed route has the same short name; otherwise empty. */
  ends: string[]
}

/** The routes of the route spans in the natural order of their names. */
export function listRoutes({ nodes, routes, routeSpans }: RegionalNetwork, shownSpans: number[]): ListedRoute[] {
  const shownRoutes = [...new Set(shownSpans.map((span) => routeSpans[span].route))]
  const isUnique = (name: string) => shownRoutes.filter((route) => routes[route].shortName === name).length === 1
  const nameOf = (stop: number | null | undefined) => (stop == null ? '?' : nodes[stop].name)
  const endsOf = (route: number) =>
    routes[route].routeSpans.map((span) => {
      const { stops } = routeSpans[span]
      return `${nameOf(stops[0])} – ${nameOf(stops.at(-1))}`
    })
  return shownRoutes
    .map((route) => {
      const { shortName, agency } = routes[route]
      return { route, shortName, agency, ends: isUnique(shortName) ? [] : endsOf(route) }
    })
    .sort((a, b) => compareNames(a.shortName, b.shortName) || compareNames(a.ends.join(), b.ends.join()))
}
