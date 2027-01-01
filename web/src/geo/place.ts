import type { Size } from './fit.ts'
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

function clamp(value: number, max: number) {
  return Math.max(0, Math.min(value, max))
}
