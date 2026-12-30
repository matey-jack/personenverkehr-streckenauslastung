import { expect, test } from 'vitest'
import { placeAtMouse, placeBesidePath } from './place.ts'
import type { Point } from './project.ts'

const area = { width: 1000, height: 600 }
const box = { width: 200, height: 50 }

test('places a box on the side of the mouse with more space, but within the area', () => {
  expect(placeAtMouse({ x: 100, y: 100 }, box, area)).toEqual({ x: 112, y: 112 })
  expect(placeAtMouse({ x: 900, y: 500 }, box, area)).toEqual({ x: 688, y: 438 })
  expect(placeAtMouse({ x: 100, y: 100 }, { width: 950, height: 50 }, area)).toEqual({ x: 50, y: 112 })
})

test('places a box above a horizontal path, or below if there is no space', () => {
  const path = (y: number): [Point, Point][] => [
    [
      { x: 200, y },
      { x: 500, y },
    ],
    [
      { x: 800, y },
      { x: 500, y },
    ],
  ]
  expect(placeBesidePath(path(300), { x: 400, y: 303 }, box, area)).toEqual({ x: 300, y: 238 })
  expect(placeBesidePath(path(30), { x: 400, y: 33 }, box, area)).toEqual({ x: 300, y: 42 })
})

test('places a box beside a vertical path, on the nearer side of the area if there is space', () => {
  const path = (x: number): [Point, Point][] => [
    [
      { x, y: 100 },
      { x, y: 500 },
    ],
  ]
  expect(placeBesidePath(path(400), { x: 400, y: 300 }, box, area)).toEqual({ x: 188, y: 275 })
  expect(placeBesidePath(path(600), { x: 600, y: 300 }, box, area)).toEqual({ x: 612, y: 275 })
  expect(placeBesidePath(path(100), { x: 100, y: 300 }, box, area)).toEqual({ x: 112, y: 275 })
})

test('keeps clear only of the part of a diagonal path that is beside the box', () => {
  const path: [Point, Point][] = [
    [
      { x: 0, y: 600 },
      { x: 1000, y: 100 },
    ],
  ]
  // Between x = 400 and 600, the path is between y = 400 and 300.
  expect(placeBesidePath(path, { x: 500, y: 350 }, box, area)).toEqual({ x: 400, y: 238 })
})
