import type { Point } from './project.ts'

export interface Size {
  width: number
  height: number
}

/** From kilometres to pixels: scaled by `scale`, then moved by `x` and `y`. */
export interface Transform {
  scale: number
  x: number
  y: number
}

/** In kilometres. */
export interface Bounds {
  left: number
  right: number
  top: number
  bottom: number
}

/** Keeps a single station, or a few close to each other, from being enlarged without limit. */
export const MAX_PIXELS_PER_KM = 50

export function boundsOf(points: Point[]): Bounds {
  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y)
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }
}

/** The transform with which the points fill the area, centered and with a margin in pixels. */
export function fitInto(points: Point[], { width, height }: Size, margin: number): Transform {
  const { left, right, top, bottom } = boundsOf(points)
  const scale = Math.min(
    Math.max(width - 2 * margin, 1) / (right - left),
    Math.max(height - 2 * margin, 1) / (bottom - top),
    MAX_PIXELS_PER_KM,
  )
  return { scale, x: (width - scale * (left + right)) / 2, y: (height - scale * (top + bottom)) / 2 }
}

export function apply({ scale, x, y }: Transform, point: Point): Point {
  return { x: scale * point.x + x, y: scale * point.y + y }
}
