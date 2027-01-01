import { expect, test } from 'vitest'
import { decode } from '../data/decode.ts'
import { smallMap } from '../testing/smallMap.ts'
import { hitTest, pointsAt } from './hitTest.ts'
import { segmentOf } from './layout.ts'

const infrastructure = decode(smallMap)
const transform = { scale: 10, x: 400, y: 300 }
const middleOf = (section: number) => {
  const [start, end] = segmentOf(infrastructure, infrastructure.sections[section], transform)
  return { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }
}

test('finds the nearest of parallel line sections', () => {
  expect(hitTest(infrastructure, transform, middleOf(0))).toEqual({ section: 0 })
  expect(hitTest(infrastructure, transform, middleOf(2))).toEqual({ section: 2 })
})

test('finds nothing beside the line', () => {
  const { x, y } = middleOf(1)
  expect(hitTest(infrastructure, transform, { x, y: y + 5 })).toEqual({ section: 1 })
  expect(hitTest(infrastructure, transform, { x, y: y + 20 })).toBeNull()
  expect(hitTest(infrastructure, transform, { x: 2000, y: 300 })).toBeNull()
})

test('an operational point comes before the line sections, but not a hidden switch', () => {
  expect(hitTest(infrastructure, transform, { x: 401, y: 300 })).toEqual({ point: 1 })
  const onlySwitch = {
    ...infrastructure,
    points: infrastructure.points.map((point) => ({ ...point, opType: 'switch' })),
  }
  expect(hitTest(onlySwitch, { ...transform, scale: 1 }, { x: 400, y: 300 })).toHaveProperty('section')
})

test('finds all operational points at the same place', () => {
  expect(pointsAt(infrastructure, 1)).toEqual([1, 3])
  expect(pointsAt(infrastructure, 3)).toEqual([3, 1])
  expect(pointsAt(infrastructure, 0)).toEqual([0])
})
