import { expect, test } from 'vitest'
import networkText from '../../../pipeline/data/network/network.json?raw'
import servicesText from '../../../pipeline/data/network/services.json?raw'
import { decode } from './decode.ts'
import { checkNetworkFile, checkServicesFile } from './files.ts'
import type { Run } from './model.ts'

// Checks on the committed data files, to notice when the pipeline changes the format without the frontend. They must
// hold for any data, so they don't check numbers that change with the data set.

const { nodes, lines, routes, routeCores, hubs } = decode(
  checkNetworkFile(JSON.parse(networkText)),
  checkServicesFile(JSON.parse(servicesText)),
)

const startOf = (run: Run) => lines[run.line].nodes[run.from]
const endOf = (run: Run) => lines[run.line].nodes[run.to]
const paths = routeCores.flatMap(({ name, stops, path }) => (path ? [{ name, stops, path }] : []))

test('no table is empty', () => {
  for (const table of [nodes, lines, routes, routeCores, hubs, paths]) expect(table).not.toHaveLength(0)
})

test('all references exist', () => {
  const isNode = (node: number) => nodes[node] !== undefined
  expect(lines.filter((line) => !line.nodes.every(isNode))).toEqual([])
  expect(lines.filter((line) => line.sections.length !== line.nodes.length - 1)).toEqual([])
  expect(hubs.filter((hub) => !isNode(hub.node))).toEqual([])
  expect(routeCores.filter((core) => !core.stops.every((stop) => stop === null || isNode(stop)))).toEqual([])
  const runs = [...routes.flatMap((route) => route.coverage), ...paths.flatMap(({ path }) => path)]
  expect(runs.filter((run) => !isNode(startOf(run)) || !isNode(endOf(run)) || run.from === run.to)).toEqual([])
})

test('consecutive runs of a path meet', () => {
  const broken = paths.filter(({ path }) => path.some((run, i) => i > 0 && startOf(run) !== endOf(path[i - 1])))
  expect(broken).toEqual([])
})

test('each path starts and ends at the ends of its route core', () => {
  const wrong = paths.filter(
    ({ stops, path }) => startOf(path[0]) !== stops[0] || endOf(path[path.length - 1]) !== stops[stops.length - 1],
  )
  expect(wrong).toEqual([])
})
