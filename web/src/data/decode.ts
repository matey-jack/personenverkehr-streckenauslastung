import { type Point, project } from '../geo/project.ts'
import type { NetworkFile, ServicesFile } from './files.ts'
import type { Line, RegionalNetwork, Route, RouteSpan, Run } from './model.ts'

/** Turns the columns of the two files into objects and adds what the files leave out. */
export function decode(network: NetworkFile, services: ServicesFile): RegionalNetwork {
  const lines = decodeLines(network)
  const routes = decodeRoutes(services)
  const routeSpans = decodeRouteSpans(services, routes)
  addServicesToSections(lines, routes, routeSpans)
  const { node, rank } = services.hubs
  return {
    nodes: decodeNodes(network, lines),
    lines,
    routes,
    routeSpans,
    hubs: node.map((n, i) => ({ node: n, rank: rank[i] })),
  }
}

function decodeNodes({ nodes }: NetworkFile, lines: Line[]) {
  const sectionCounts = nodes.id.map(() => 0)
  for (const line of lines) {
    for (let i = 0; i < line.sections.length; i++) {
      sectionCounts[line.nodes[i]]++
      sectionCounts[line.nodes[i + 1]]++
    }
  }
  return nodes.id.map((id, i) => ({
    id,
    name: nodes.name[i],
    position: decodePosition(nodes.lat[i], nodes.lon[i], nodes.name[i]),
    sectionCount: sectionCounts[i],
  }))
}

/** The format allows missing coordinates, but the data has none, and the viewer could not draw such a node. */
function decodePosition(lat: number | null, lon: number | null, name: string): Point {
  if (lat === null || lon === null) throw new Error(`network.json has no coordinates for ${name}.`)
  return project(lat / 100_000, lon / 100_000)
}

function decodeLines({ lines }: NetworkFile): Line[] {
  return lines.nodes.map((nodes, line) => ({
    nodes,
    sections: lines.medianSecs[line].map((medianSecs, i) => ({
      medianSecs,
      tripDays: lines.tripDays[line][i],
      routeSpans: [],
      routes: [],
    })),
  }))
}

function decodeRoutes({ routes }: ServicesFile): Route[] {
  return routes.id.map((id, i) => ({
    id,
    shortName: routes.shortName[i],
    type: routes.type[i],
    agency: routes.agency[i],
    coverage: decodeRuns(routes.coverage[i]),
    routeSpans: [],
  }))
}

/** Also adds the route spans to their routes. */
function decodeRouteSpans({ mainRouteSpans }: ServicesFile, routes: Route[]): RouteSpan[] {
  return mainRouteSpans.route.map((route, i) => {
    routes[route].routeSpans.push(i)
    const path = mainRouteSpans.path[i]
    return {
      route,
      name: routes[route].shortName + (mainRouteSpans.suffix[i] ?? ''),
      tripDays: mainRouteSpans.tripDays[i],
      stops: mainRouteSpans.stops[i],
      path: path && decodeRuns(path),
    }
  })
}

function decodeRuns(flat: number[]): Run[] {
  const runs: Run[] = []
  for (let i = 0; i < flat.length; i += 3) runs.push({ line: flat[i], from: flat[i + 1], to: flat[i + 2] })
  return runs
}

function addServicesToSections(lines: Line[], routes: Route[], routeSpans: RouteSpan[]) {
  routes.forEach((route, i) => {
    for (const section of sectionsOf(route.coverage, lines)) section.routes.push(i)
  })
  routeSpans.forEach((span, i) => {
    // A path can use the same section twice, hence the set.
    for (const section of new Set(sectionsOf(span.path ?? [], lines))) section.routeSpans.push(i)
  })
}

function sectionsOf(runs: Run[], lines: Line[]) {
  return runs.flatMap(({ line, from, to }) => lines[line].sections.slice(Math.min(from, to), Math.max(from, to)))
}
