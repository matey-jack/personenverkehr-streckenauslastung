import { expect, test } from 'vitest'
import { smallMap } from '../testing/smallMap.ts'
import { decode } from './decode.ts'

const { points, sections, bundles, lines, corners } = decode(smallMap)

test('replaces references by indexes', () => {
  expect(sections.map(({ start, end }) => [start, end])).toEqual([
    [0, 1],
    [1, 2],
    [1, 0],
  ])
  expect([...lines]).toEqual([
    ['1000', [0, 1]],
    ['2000', [2]],
  ])
})

test('groups parallel line sections, whatever their direction', () => {
  expect(bundles).toEqual([[0, 2], [1]])
  expect(sections.map(({ bundle, lane }) => [bundle, lane])).toEqual([
    [0, -0.5],
    [1, 0],
    [0, 0.5],
  ])
})

test('projects the coordinates and finds the corners', () => {
  expect(points[1].position).toEqual({ x: 0, y: 0 })
  expect(corners[0].x).toBe(points[0].position.x)
  expect(corners[1].x).toBe(points[2].position.x)
})

test('fails if an operational point is missing', () => {
  expect(() => decode({ ...smallMap, operationalPoints: smallMap.operationalPoints.slice(1) })).toThrow('A')
})
