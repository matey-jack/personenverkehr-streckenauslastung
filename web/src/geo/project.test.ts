import { expect, test } from 'vitest'
import { project } from './project.ts'

/** The distance on the sphere (haversine formula), to compare with. */
function sphereKm([lat1, lon1]: number[], [lat2, lon2]: number[]) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180
  const a =
    Math.sin(radians(lat2 - lat1) / 2) ** 2 +
    Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(radians(lon2 - lon1) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(a))
}

test('x points east and y south', () => {
  const origin = project(51, 10.5)
  expect(origin.x).toBeCloseTo(0)
  expect(origin.y).toBeCloseTo(0)
  expect(project(51, 11).x).toBeGreaterThan(0)
  expect(project(52, 10.5).y).toBeLessThan(0)
})

test.each([
  ['München – Hamburg', [48.14, 11.56], [53.55, 10.01]],
  ['Aachen – Görlitz', [50.77, 6.09], [51.15, 14.98]],
  ['Freiburg – Basel', [48.0, 7.84], [47.55, 7.59]],
  ['Flensburg – Westerland', [54.77, 9.44], [54.91, 8.31]],
])('distance %s', (_, from, to) => {
  const a = project(from[0], from[1])
  const b = project(to[0], to[1])
  const ratio = Math.hypot(a.x - b.x, a.y - b.y) / sphereKm(from, to)
  expect(Math.abs(ratio - 1)).toBeLessThan(0.005)
})
