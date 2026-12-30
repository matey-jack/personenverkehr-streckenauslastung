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
  routesFile,
  VIA_DORF,
  WEST,
  WESTERN,
} from '../testing/smallNetwork.ts'
import { hopPaths } from './hops.ts'

const network = decode(networkFile, routesFile)

test('a hop has all line sections and passed stations between two stops', () => {
  expect(hopPaths(network, 0)).toEqual([
    {
      from: OST,
      to: HUBSTADT,
      passed: [FELD, GABEL, KREUZ],
      sections: [
        { line: EASTERN, i: 1 },
        { line: EASTERN, i: 0 },
        { line: DIRECT, i: 0 },
        { line: WESTERN, i: 0 },
      ],
      secs: 5400 + 540 + 900 + 480,
    },
    { from: HUBSTADT, to: WEST, passed: [], sections: [{ line: WESTERN, i: 1 }], secs: 7200 },
  ])
})

test('without passed stations, each line section is a hop', () => {
  expect(hopPaths(network, 1).map(({ from, to, passed }) => [from, to, passed])).toEqual([
    [FELD, GABEL, []],
    [GABEL, DORF, []],
    [DORF, KREUZ, []],
    [KREUZ, HUBSTADT, []],
  ])
})

test('a station can be passed first and be a stop later, on the way back', () => {
  // From Hubstadt past Kreuz to Dorf, and back to Kreuz.
  const span = {
    ...network.routeSpans[1],
    stops: [HUBSTADT, DORF, KREUZ],
    path: [
      { line: WESTERN, from: 1, to: 0 },
      { line: VIA_DORF, from: 2, to: 1 },
      { line: VIA_DORF, from: 1, to: 2 },
    ],
  }
  const hops = hopPaths({ ...network, routeSpans: network.routeSpans.with(1, span) }, 1)
  expect(hops.map(({ from, to, passed }) => [from, to, passed])).toEqual([
    [HUBSTADT, DORF, [KREUZ]],
    [DORF, KREUZ, []],
  ])
})

test('a route span without a path has no hops', () => {
  expect(hopPaths(network, 4)).toEqual([])
})
