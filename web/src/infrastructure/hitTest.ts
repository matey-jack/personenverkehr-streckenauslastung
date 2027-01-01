import type { Infrastructure } from '../data/model.ts'
import { apply, type Transform } from '../geo/fit.ts'
import type { Point } from '../geo/project.ts'
import { segmentOf } from './layout.ts'
import { isPointShown, pointRadius } from './style.ts'

/** How far the mouse can be from an element, in pixels: from the edge of an operational point, from the middle of a line. */
const POINT_TOLERANCE = 2
const LINE_TOLERANCE = 6

export type Hit = { point: number } | { section: number }

/** The element at a pixel. An operational point comes before the line sections that meet there. */
export function hitTest(infrastructure: Infrastructure, transform: Transform, pixel: Point): Hit | null {
  const { points, sections } = infrastructure
  const point = nearest(
    points,
    ({ opType, position }) =>
      isPointShown(opType, transform.scale) ? distance(apply(transform, position), pixel) : Number.POSITIVE_INFINITY,
    pointRadius(transform.scale) + POINT_TOLERANCE,
  )
  if (point !== null) return { point }
  const section = nearest(
    sections,
    (candidate) => distanceToSegment(segmentOf(infrastructure, candidate, transform), pixel),
    LINE_TOLERANCE,
  )
  return section === null ? null : { section }
}

/** All operational points with the same coordinates as this one, which comes first. */
export function pointsAt({ points }: Infrastructure, point: number): number[] {
  const { lat, long } = points[point]
  const others = [...points.keys()].filter((i) => i !== point && points[i].lat === lat && points[i].long === long)
  return [point, ...others]
}

function nearest<Item>(items: Item[], distanceOf: (item: Item) => number, limit: number): number | null {
  let best: number | null = null
  let bestDistance = limit
  items.forEach((item, i) => {
    const d = distanceOf(item)
    if (d > bestDistance || (d === bestDistance && best !== null)) return
    best = i
    bestDistance = d
  })
  return best
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

function distanceToSegment([start, end]: [Point, Point], pixel: Point): number {
  const x = end.x - start.x
  const y = end.y - start.y
  const square = x * x + y * y
  const along = square === 0 ? 0 : ((pixel.x - start.x) * x + (pixel.y - start.y) * y) / square
  const fraction = Math.min(Math.max(along, 0), 1)
  return distance({ x: start.x + fraction * x, y: start.y + fraction * y }, pixel)
}
