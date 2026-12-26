import { expect, test } from 'vitest'
import { decode } from '../data/decode.ts'
import {
  DIRECT,
  DORF,
  EASTERN,
  FELD,
  GABEL,
  HUBSTADT,
  KREUZ,
  networkFile,
  OST,
  servicesFile,
  VIA_DORF,
  WEST,
  WESTERN,
} from '../testing/smallNetwork.ts'
import { selectNetwork } from './select.ts'

const network = decode(networkFile, servicesFile)
const select = (...hubs: number[]) => selectNetwork(network, hubs)
const nodesOf = (...hubs: number[]) => select(...hubs).stations.map(({ node }) => node)

test('shows nothing without a selected hub station', () => {
  expect(select()).toEqual({ routeCores: [], ranges: [], stations: [] })
})

test('shows the route cores that stop at a hub station, but not those that only pass it', () => {
  expect(select(GABEL).routeCores).toEqual([1, 3])
  expect(select(HUBSTADT).routeCores).toEqual([0, 1, 4])
  expect(select(GABEL, HUBSTADT).routeCores).toEqual([0, 1, 3, 4])
})

test('shows only the used part of a line', () => {
  expect(select(GABEL).ranges).toEqual([
    { line: VIA_DORF, from: 0, to: 2 },
    { line: DIRECT, from: 0, to: 1 },
    { line: EASTERN, from: 0, to: 1 },
    { line: WESTERN, from: 0, to: 1 },
  ])
})

test('has the stations in the same order whatever is selected, so that their elements stay in place', () => {
  expect(nodesOf(GABEL)).toEqual([DORF, FELD, GABEL, HUBSTADT, KREUZ])
  expect(nodesOf(HUBSTADT, GABEL)).toEqual([DORF, FELD, GABEL, HUBSTADT, KREUZ, OST, WEST])
})

test('splits the used parts of a line where a section between them is unused', () => {
  const lines = network.lines.with(EASTERN, {
    nodes: [GABEL, FELD, DORF, OST],
    sections: [[1], [], [1]].map((routeCores) => ({ medianSecs: 60, tripDays: 1, routeCores, routes: [] })),
  })
  const { ranges } = selectNetwork({ ...network, lines }, [GABEL])
  expect(ranges.filter((range) => range.line === EASTERN)).toEqual([
    { line: EASTERN, from: 0, to: 1 },
    { line: EASTERN, from: 2, to: 3 },
  ])
})

test('tells the kinds of stations apart by the whole network, not by the part shown', () => {
  const kinds = new Map(select(HUBSTADT).stations.map(({ node, kind }) => [node, kind]))
  expect(kinds).toEqual(
    new Map([
      [DORF, 'stop'],
      [FELD, 'stop'],
      [GABEL, 'hub'],
      [HUBSTADT, 'hub'],
      [KREUZ, 'junction'],
      [OST, 'terminal'],
      [WEST, 'terminal'],
    ]),
  )
})

test('knows which hub stations would add route cores', () => {
  const adding = (...hubs: number[]) =>
    select(...hubs)
      .stations.filter((station) => station.addsRouteCores)
      .map(({ node }) => node)
  expect(adding(GABEL)).toEqual([HUBSTADT])
  expect(adding(HUBSTADT)).toEqual([GABEL])
  expect(adding(GABEL, HUBSTADT)).toEqual([])
  // Without RB2, whose only route core stops at Gabel alone, Hubstadt already shows all route cores of Gabel.
  const routeCores = network.routeCores.toSpliced(3, 1)
  expect(selectNetwork({ ...network, routeCores }, [HUBSTADT]).stations.some((s) => s.addsRouteCores)).toBe(false)
})

test('shows a selected hub station even if its route cores have no path', () => {
  const routeCores = network.routeCores.filter((core) => core.path === null)
  const lines = network.lines.map((line) => ({
    ...line,
    sections: line.sections.map((section) => ({ ...section, routeCores: [] })),
  }))
  expect(selectNetwork({ ...network, lines, routeCores }, [HUBSTADT])).toEqual({
    routeCores: [0],
    ranges: [],
    stations: [{ node: HUBSTADT, kind: 'hub', addsRouteCores: false }],
  })
})
