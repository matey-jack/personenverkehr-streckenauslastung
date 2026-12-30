import { boundsOf, type Size } from './fit.ts'
import type { Point } from './project.ts'

/** Between a box and what it is placed beside, in pixels. */
const OFFSET = 12

/** The top left corner of a box beside the mouse, on the side with more space. */
export function placeAtMouse(mouse: Point, box: Size, area: Size): Point {
  return {
    x: clamp(mouse.x < area.width / 2 ? mouse.x + OFFSET : mouse.x - OFFSET - box.width, area.width - box.width),
    y: clamp(mouse.y < area.height / 2 ? mouse.y + OFFSET : mouse.y - OFFSET - box.height, area.height - box.height),
  }
}

/**
 * The top left corner of a box near the mouse that doesn't cover the path: above or below it if the path is wider than
 * high, else to its left or right. It only keeps clear of the part of the path that it is beside, so that it isn't far
 * from the mouse if the path is long and diagonal.
 *
 * If there is space, it is above or towards the nearer side of the area, because the tooltip about the hop is in the
 * bottom corner on the other side.
 */
export function placeBesidePath(path: [Point, Point][], mouse: Point, box: Size, area: Size): Point {
  const { left, right, top, bottom } = boundsOf(path.flat())
  if (right - left >= bottom - top) {
    const x = clamp(mouse.x - box.width / 2, area.width - box.width)
    return { x, y: across(path, x, box.width, box.height, area.height, true) }
  }
  // The same with the axes swapped.
  const swap = ({ x, y }: Point): Point => ({ x: y, y: x })
  const swapped = path.map(([start, end]): [Point, Point] => [swap(start), swap(end)])
  const y = clamp(mouse.y - box.height / 2, area.height - box.height)
  return { x: across(swapped, y, box.height, box.width, area.width, mouse.x < area.width / 2), y }
}

/** The y of a box that takes `width` from `x` on, before or after the part of the path in this range of x. */
function across(path: [Point, Point][], x: number, width: number, height: number, max: number, preferBefore: boolean) {
  const ys = path.flatMap((segment) => clip(segment, x, x + width))
  const before = Math.min(...ys) - OFFSET - height
  const after = Math.max(...ys) + OFFSET
  const fitsBefore = before >= 0
  const fitsAfter = after + height <= max
  return clamp(fitsBefore && (preferBefore || !fitsAfter) ? before : after, max - height)
}

/** The y at both ends of the part of the segment between the two x; none if it is outside. */
function clip([a, b]: [Point, Point], from: number, to: number): number[] {
  const [start, end] = a.x <= b.x ? [a, b] : [b, a]
  if (end.x < from || start.x > to) return []
  if (start.x === end.x) return [start.y, end.y]
  const yAt = (x: number) => start.y + ((x - start.x) / (end.x - start.x)) * (end.y - start.y)
  return [yAt(Math.max(start.x, from)), yAt(Math.min(end.x, to))]
}

function clamp(value: number, max: number) {
  return Math.max(0, Math.min(value, max))
}
