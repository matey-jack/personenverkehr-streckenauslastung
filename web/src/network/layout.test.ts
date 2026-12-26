import { expect, test } from 'vitest'
import { decode } from '../data/decode.ts'
import {
  EASTERN,
  FELD,
  GABEL,
  HUBSTADT,
  networkFile,
  OST,
  servicesFile,
  WEST,
  WESTERN,
} from '../testing/smallNetwork.ts'
import { layOutSegments } from './layout.ts'

const network = decode(networkFile, servicesFile)
const position = (node: number) => network.nodes[node].position

test('segment mode has one piece per section of the ranges', () => {
  const ranges = [
    { line: EASTERN, from: 0, to: 2 },
    { line: WESTERN, from: 1, to: 2 },
  ]
  expect(layOutSegments(network, ranges)).toEqual([
    { sections: { line: EASTERN, from: 0, to: 1 }, start: position(GABEL), end: position(FELD) },
    { sections: { line: EASTERN, from: 1, to: 2 }, start: position(FELD), end: position(OST) },
    { sections: { line: WESTERN, from: 1, to: 2 }, start: position(HUBSTADT), end: position(WEST) },
  ])
})
