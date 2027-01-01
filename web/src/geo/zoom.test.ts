import { expect, test } from 'vitest'
import { apply, fitInto } from './fit.ts'
import type { Point } from './project.ts'
import { limitCenter, pan, wheelFactor, type Zoom, zoomAround, zoomed, zoomTo } from './zoom.ts'

const size = { width: 420, height: 220 }
const points = [
  { x: -100, y: 50 },
  { x: 100, y: 100 },
]
const fitted = fitInto(points, size, 10) // With a scale of 2.
const pixelOf = (point: Point, zoom: Zoom | null, area = size) => apply(zoomed(fitted, zoom, area), point)

function expectClose(actual: Point, expected: Point) {
  expect(actual.x).toBeCloseTo(expected.x)
  expect(actual.y).toBeCloseTo(expected.y)
}

test('without a zoom, the drawing is fitted', () => {
  expect(zoomed(fitted, null, size)).toBe(fitted)
})

test('zooming keeps what is under the mouse in place, also when repeated', () => {
  const pixel = pixelOf(points[1], null)
  const once = zoomAround(fitted, null, size, pixel, 3)
  const twice = zoomAround(fitted, once, size, pixel, 1.5)
  expect(zoomed(fitted, twice, size).scale).toBeCloseTo(9)
  expectClose(pixelOf(points[1], once), pixel)
  expectClose(pixelOf(points[1], twice), pixel)
})

test('the scale is limited in both directions', () => {
  const scaleAfter = (factor: number, start = fitted) =>
    zoomed(start, zoomAround(start, null, size, { x: 0, y: 0 }, factor), size).scale
  expect(scaleAfter(1000)).toBe(50)
  expect(scaleAfter(0.001)).toBe(0.5)
  // A fitted scale at the maximum stays as it is.
  const single = fitInto([points[0]], size, 10)
  expect(zoomAround(single, null, size, { x: 0, y: 0 }, 2)).toBeNull()
})

test('panning moves the drawing by the pixels, whatever the scale', () => {
  const { x, y } = pixelOf(points[0], null)
  expectClose(pixelOf(points[0], pan(fitted, null, size, { x: 30, y: -20 })), { x: x + 30, y: y - 20 })

  const zoom = zoomAround(fitted, null, size, { x: 0, y: 0 }, 4)
  const before = pixelOf(points[0], zoom)
  expectClose(pixelOf(points[0], pan(fitted, zoom, size, { x: 5, y: 7 })), { x: before.x + 5, y: before.y + 7 })
})

test('the point in the middle stays there when the size changes', () => {
  const zoom = { factor: 3, center: points[0] }
  expectClose(pixelOf(points[0], zoom, { width: 1000, height: 600 }), { x: 500, y: 300 })
})

test('the middle stays within the bounds', () => {
  const bounds = { left: -100, right: 100, top: 50, bottom: 100 }
  const limited = (center: Point) => limitCenter({ factor: 2, center }, bounds)?.center
  expect(limited({ x: -300, y: 300 })).toEqual({ x: -100, y: 100 })
  expect(limited({ x: 20, y: 60 })).toEqual({ x: 20, y: 60 })
  expect(limitCenter(null, bounds)).toBeNull()
})

test('turning the wheel back leads to the same scale', () => {
  const wheel = (deltaY: number, deltaMode = 0, ctrlKey = false) => wheelFactor({ deltaY, deltaMode, ctrlKey })
  expect(wheel(-100)).toBeGreaterThan(1)
  expect(wheel(-100) * wheel(100)).toBeCloseTo(1)
  expect(wheel(-3, 1)).toBeCloseTo(wheel(-99))
  expect(wheel(-100, 0, true) * wheel(100, 0, true)).toBeCloseTo(1)
  expect(wheel(-100, 0, true)).toBeLessThan(1.5)
})

test('zooms to points, which then fill the area', () => {
  const target = [
    { x: 0, y: 60 },
    { x: 40, y: 70 },
  ]
  const zoom = zoomTo(fitted, target, size, 10)
  expectClose(pixelOf(target[0], zoom), { x: 10, y: 60 })
  expectClose(pixelOf(target[1], zoom), { x: 410, y: 160 })
})
