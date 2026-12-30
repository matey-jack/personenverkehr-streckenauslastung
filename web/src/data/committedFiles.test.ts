import { describe, expect, test } from 'vitest'
import longDistanceNetworkText from '../../../pipeline/data/network/long-distance/network.json?raw'
import longDistanceRoutesText from '../../../pipeline/data/network/long-distance/routes.json?raw'
import networkText from '../../../pipeline/data/network/network.json?raw'
import routesText from '../../../pipeline/data/network/routes.json?raw'
import { hopPaths } from '../network/hops.ts'
import { decode } from './decode.ts'
import { checkNetworkFile, checkRoutesFile } from './files.ts'
import type { Run } from './model.ts'

// Checks on the committed data files, to notice when the pipeline changes the format without the frontend. They must
// hold for any data, so they don't check numbers that change with the data set.

describe.each([
  ['regional', networkText, routesText],
  ['long-distance', longDistanceNetworkText, longDistanceRoutesText],
])('the %s network', (_, networkText, routesText) => {
  const network = decode(checkNetworkFile(JSON.parse(networkText)), checkRoutesFile(JSON.parse(routesText)))
  const { nodes, lines, routes, routeSpans, hubs } = network

  const startOf = (run: Run) => lines[run.line].nodes[run.from]
  const endOf = (run: Run) => lines[run.line].nodes[run.to]
  const paths = routeSpans.flatMap(({ stops, path }) => (path ? [{ stops, path }] : []))

  test('no table is empty', () => {
    for (const table of [nodes, lines, routes, routeSpans, hubs, paths]) expect(table).not.toHaveLength(0)
  })

  test('all references exist', () => {
    const isNode = (node: number) => nodes[node] !== undefined
    expect(lines.filter((line) => !line.nodes.every(isNode))).toEqual([])
    expect(lines.filter((line) => line.sections.length !== line.nodes.length - 1)).toEqual([])
    expect(hubs.filter((hub) => !isNode(hub.node))).toEqual([])
    expect(routeSpans.filter((span) => !span.stops.every((stop) => stop === null || isNode(stop)))).toEqual([])
    const runs = [...routes.flatMap((route) => route.coverage), ...paths.flatMap(({ path }) => path)]
    expect(runs.filter((run) => !isNode(startOf(run)) || !isNode(endOf(run)) || run.from === run.to)).toEqual([])
  })

  test('consecutive runs of a path meet', () => {
    const broken = paths.filter(({ path }) => path.some((run, i) => i > 0 && startOf(run) !== endOf(path[i - 1])))
    expect(broken).toEqual([])
  })

  test('each path starts and ends at the ends of its route span', () => {
    const wrong = paths.filter(
      ({ stops, path }) => startOf(path[0]) !== stops[0] || endOf(path[path.length - 1]) !== stops[stops.length - 1],
    )
    expect(wrong).toEqual([])
  })

  test('each path reaches all stops in order', () => {
    const wrong = routeSpans.filter(({ stops, path }, span) => {
      const reached = hopPaths(network, span).map(({ to }) => to)
      return path && reached.join() !== stops.slice(1).join()
    })
    expect(wrong).toEqual([])
  })
})
