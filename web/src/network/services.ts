import type { RegionalNetwork, Run } from '../data/model.ts'
import { compareNames } from './names.ts'

/** The names of what runs on some sections, in natural order. No name occurs twice, not even across the two lists. */
export interface Services {
  /** The route cores whose path uses one of the sections. */
  routeCores: string[]
  /** The other routes whose coverage includes one of the sections. */
  otherRoutes: string[]
}

export function servicesOn({ lines, routes, routeCores }: RegionalNetwork, { line, from, to }: Run): Services {
  const sections = lines[line].sections.slice(from, to)
  const cores = [...new Set(sections.flatMap((section) => section.routeCores))]
  const routesOfCores = new Set(cores.map((core) => routeCores[core].route))
  const others = sections.flatMap((section) => section.routes).filter((route) => !routesOfCores.has(route))

  const coreNames = new Set(cores.map((core) => routeCores[core].name))
  const otherNames = new Set(others.map((route) => routes[route].shortName).filter((name) => !coreNames.has(name)))
  return { routeCores: [...coreNames].sort(compareNames), otherRoutes: [...otherNames].sort(compareNames) }
}
