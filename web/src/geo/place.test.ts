import { expect, test } from 'vitest'
import { placeAtMouse } from './place.ts'

const area = { width: 1000, height: 600 }
const box = { width: 200, height: 50 }

test('places a box on the side of the mouse with more space, but within the area', () => {
  expect(placeAtMouse({ x: 100, y: 100 }, box, area)).toEqual({ x: 112, y: 112 })
  expect(placeAtMouse({ x: 900, y: 500 }, box, area)).toEqual({ x: 688, y: 438 })
  expect(placeAtMouse({ x: 100, y: 100 }, { width: 950, height: 50 }, area)).toEqual({ x: 50, y: 112 })
})
