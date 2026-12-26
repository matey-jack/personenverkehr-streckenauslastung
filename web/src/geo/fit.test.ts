import { expect, test } from 'vitest'
import { apply, fitInto } from './fit.ts'

const size = { width: 420, height: 220 }

test('fills the area up to the margin, centered in the other direction', () => {
  const points = [
    { x: -100, y: 50 },
    { x: 100, y: 100 },
  ]
  const transform = fitInto(points, size, 10)
  expect(transform.scale).toBe(2)
  expect(points.map((point) => apply(transform, point))).toEqual([
    { x: 10, y: 60 },
    { x: 410, y: 160 },
  ])
})

test('is limited by the height if the points are far apart from north to south', () => {
  const points = [
    { x: 0, y: 0 },
    { x: 10, y: 100 },
  ]
  expect(fitInto(points, size, 10).scale).toBe(2)
})

test('puts a single point in the middle', () => {
  const point = { x: 30, y: -40 }
  expect(apply(fitInto([point], size, 10), point)).toEqual({ x: 210, y: 110 })
})

test('has a positive scale even if the area is smaller than the margins', () => {
  const points = [
    { x: 0, y: 0 },
    { x: 10, y: 10 },
  ]
  expect(fitInto(points, { width: 5, height: 5 }, 10).scale).toBeGreaterThan(0)
})
