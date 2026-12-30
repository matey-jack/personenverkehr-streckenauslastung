import type { Network } from '../data/model.ts'
import { CATEGORIES, type Category, categoryOf, compareNames, nameInCategory } from './names.ts'

/** An entry of the list of the shown routes. */
export interface ListedRoute {
  route: number
  /** Always 'others' in the regional network. */
  category: Category
  /** As shown, see `nameInCategory`. */
  name: string
  agency: string | null
  /** Its route spans with the names of their end stations, the primary one first. */
  routeSpans: { routeSpan: number; ends: string }[]
}

const allEnds = ({ routeSpans }: ListedRoute) => routeSpans.map(({ ends }) => ends).join()

/** The shown routes by category, and within each in the natural order of their names. */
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
      const category = categoryOf(routes[route])
      return { route, category, name: nameInCategory(routes[route]), agency, routeSpans: spansOf(route) }
    })
    .sort(
      (a, b) =>
        CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) ||
        compareNames(a.name, b.name) ||
        compareNames(allEnds(a), allEnds(b)),
    )
}

/** Where the parts of the list start, from the top of its content, and how far it is scrolled. All in pixels. */
export interface ListScroll {
  /** Ascending, at least one. */
  starts: number[]
  scrollTop: number
  /** The largest possible `scrollTop`; 0 if everything fits. */
  maxScrollTop: number
}

/** The index of the part at the top of the visible list, or of the last one if the list is scrolled to its end. */
export function partInView({ starts, scrollTop, maxScrollTop }: ListScroll) {
  // Browsers round the position, so it can be a fraction of a pixel short.
  const position = scrollTop + 1
  if (maxScrollTop > 0 && position >= maxScrollTop) return starts.length - 1
  return Math.max(
    0,
    starts.findLastIndex((start) => start <= position),
  )
}
