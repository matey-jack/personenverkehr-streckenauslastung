import type { Network } from '../data/model.ts'
import { compareNames, displayName } from './names.ts'

/** An entry of the list of the shown routes. */
export interface ListedRoute {
  route: number
  /** As shown, see `displayName`. */
  name: string
  agency: string | null
  /** Its route spans with the names of their end stations, the primary one first. */
  routeSpans: { routeSpan: number; ends: string }[]
}

const allEnds = ({ routeSpans }: ListedRoute) => routeSpans.map(({ ends }) => ends).join()

/** The shown routes in the natural order of their names. */
export function listRoutes({ nodes, routes, routeSpans }: Network, shownRoutes: number[]): ListedRoute[] {
  const nameOf = (stop: number | null | undefined) => (stop == null ? '?' : nodes[stop].name)
  const spansOf = (route: number) =>
    routes[route].routeSpans.map((span) => {
      const { stops } = routeSpans[span]
      return { routeSpan: span, ends: `${nameOf(stops[0])} – ${nameOf(stops.at(-1))}` }
    })
  return shownRoutes
    .map((route) => {
      const { agency } = routes[route]
      return { route, name: displayName(routes[route]), agency, routeSpans: spansOf(route) }
    })
    .sort((a, b) => compareNames(a.name, b.name) || compareNames(allEnds(a), allEnds(b)))
}
