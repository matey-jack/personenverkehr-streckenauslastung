import type { RegionalNetwork } from '../data/model.ts'

/** An entry of the list of the shown routes. */
export interface ListedRoute {
  route: number
  shortName: string
  /** The end stations of each of its route cores, if another listed route has the same short name; otherwise empty. */
  ends: string[]
}

const collator = new Intl.Collator('de', { numeric: true })

/** The routes of the route cores in the natural order of their names, so RE3 before RE16. */
export function listRoutes({ nodes, routes, routeCores }: RegionalNetwork, shownCores: number[]): ListedRoute[] {
  const shownRoutes = [...new Set(shownCores.map((core) => routeCores[core].route))]
  const isUnique = (name: string) => shownRoutes.filter((route) => routes[route].shortName === name).length === 1
  const nameOf = (stop: number | null | undefined) => (stop == null ? '?' : nodes[stop].name)
  const endsOf = (route: number) =>
    routes[route].routeCores.map((core) => {
      const { stops } = routeCores[core]
      return `${nameOf(stops[0])} – ${nameOf(stops.at(-1))}`
    })
  return shownRoutes
    .map((route) => {
      const { shortName } = routes[route]
      return { route, shortName, ends: isUnique(shortName) ? [] : endsOf(route) }
    })
    .sort((a, b) => collator.compare(a.shortName, b.shortName) || collator.compare(a.ends.join(), b.ends.join()))
}
