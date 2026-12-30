import { expect, test } from 'vitest'
import { decode } from '../data/decode.ts'
import { EASTERN, FELD, GABEL, HUBSTADT, networkFile, OST, routesFile, WEST, WESTERN } from '../testing/smallNetwork.ts'
import { layOutBand, layOutLanes, layOutPieces } from './layout.ts'

const network = decode(networkFile, routesFile)
const position = (node: number) => network.nodes[node].position

test('there is one piece per section of the ranges', () => {
  const ranges = [
    { line: EASTERN, from: 0, to: 2 },
    { line: WESTERN, from: 1, to: 2 },
  ]
  expect(layOutPieces(network, ranges)).toEqual([
    { sections: { line: EASTERN, from: 0, to: 1 }, start: position(GABEL), end: position(FELD) },
    { sections: { line: EASTERN, from: 1, to: 2 }, start: position(FELD), end: position(OST) },
    { sections: { line: WESTERN, from: 1, to: 2 }, start: position(HUBSTADT), end: position(WEST) },
  ])
})

test('a section used by a single route span is drawn in its place', () => {
  const section = { line: EASTERN, i: 0, colors: [2], reversed: false }
  expect(layOutLanes(network, [section], 1)).toEqual([
    { section, color: 2, start: position(GABEL), end: position(FELD) },
  ])
})

test('route spans sharing a section are side by side, on the same side whatever the direction of the line', () => {
  // The line runs almost exactly east, so the lanes differ only in y.
  const middle = (position(GABEL).y + position(FELD).y) / 2
  const offsets = (reversed: boolean) =>
    layOutLanes(network, [{ line: EASTERN, i: 0, colors: [0, 1, 2], reversed }], 2).map(
      ({ start, end }) => (start.y + end.y) / 2 - middle,
    )
  expect(offsets(false)).toEqual([-2, 0, 2].map((offset) => expect.closeTo(offset)))
  expect(offsets(true)).toEqual([2, 0, -2].map((offset) => expect.closeTo(offset)))
})

test('the band behind another route follows the paths, or the regular coverage if there are none', () => {
  const coverage = [{ line: WESTERN, from: 0, to: 2 }]
  const paths = [{ line: EASTERN, i: 1, colors: [0, 1], reversed: true }]
  const rest = { coloredSpans: [], stations: new Set<number>() }
  expect(layOutBand(network, { ...rest, paths, coverage })).toEqual([
    { sections: { line: EASTERN, from: 1, to: 2 }, start: position(FELD), end: position(OST) },
  ])
  expect(layOutBand(network, { ...rest, paths: [], coverage })).toEqual(layOutPieces(network, coverage))
})
