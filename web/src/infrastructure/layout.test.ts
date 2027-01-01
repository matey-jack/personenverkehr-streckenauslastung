import { expect, test } from 'vitest'
import { decode } from '../data/decode.ts'
import { smallMap } from '../testing/smallMap.ts'
import { chainsByStyle, isInSight, segmentOf } from './layout.ts'
import { LANE_DISTANCE } from './style.ts'

const infrastructure = decode(smallMap)
const transform = { scale: 10, x: 400, y: 300 }

test('consecutive line sections of the same style form a chain', () => {
  const ids = chainsByStyle(infrastructure).map(({ chains }) => chains.map((chain) => chain.map(({ id }) => id)))
  expect(ids).toEqual([[['1000_A_B', '1000_B_C']], [['2000_B_A']]])
})

test('a gap or another style starts a new chain', () => {
  const [first, second] = smallMap.lineSections
  const chainsOf = (lineSections: typeof smallMap.lineSections) =>
    chainsByStyle(decode({ ...smallMap, lineSections })).flatMap(({ chains }) => chains)
  expect(chainsOf([second, first])).toHaveLength(2)
  expect(chainsOf([first, { ...second, maximumPermittedSpeed: 50 }])).toHaveLength(2)
})

test('parallel line sections are side by side, also with opposite directions', () => {
  const [there, , back] = infrastructure.sections.map((section) => segmentOf(infrastructure, section, transform))
  expect(there[0].x).toBeCloseTo(back[1].x, 0)
  expect(Math.abs(there[0].y - back[1].y)).toBeCloseTo(LANE_DISTANCE, 1)
  expect(Math.abs(there[1].y - back[0].y)).toBeCloseTo(LANE_DISTANCE, 1)
})

test('a line section on its own goes from point to point', () => {
  const [start] = segmentOf(infrastructure, infrastructure.sections[1], transform)
  expect(start).toEqual({ x: 400, y: 300 })
})

test('a path is in sight if it crosses the area with both ends outside', () => {
  const size = { width: 100, height: 100 }
  const path = (x1: number, x2: number) => [
    { x: x1, y: 50 },
    { x: x2, y: 50 },
  ]
  expect(isInSight(path(-50, 150), size, 0)).toBe(true)
  expect(isInSight(path(-50, -10), size, 5)).toBe(false)
  expect(isInSight(path(-50, -10), size, 10)).toBe(true)
  expect(isInSight(path(110, 150), size, 5)).toBe(false)
})
