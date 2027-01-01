import { type Bounds, boundsOf, fitInto, MAX_PIXELS_PER_KM, type Size, type Transform } from './fit.ts'
import type { Point } from './project.ts'

/** How the drawing differs from the fitted one. Not in pixels, so that it stays right when the size changes. */
export interface Zoom {
  /** The scale relative to the fitted one. */
  factor: number
  /** The point in the middle of the area, in kilometres. */
  center: Point
}

/** The smallest scale, relative to the fitted one. */
const MIN_FACTOR = 1 / 4

/** The transform to draw with. Without a zoom, it is the fitted one. */
export function zoomed(fitted: Transform, zoom: Zoom | null, { width, height }: Size): Transform {
  if (!zoom) return fitted
  const scale = fitted.scale * zoom.factor
  return { scale, x: width / 2 - scale * zoom.center.x, y: height / 2 - scale * zoom.center.y }
}

/** The zoom with which the points fill the area, with a margin in pixels. */
export function zoomTo(fitted: Transform, points: Point[], size: Size, margin: number): Zoom {
  const { left, right, top, bottom } = boundsOf(points)
  return {
    factor: fitInto(points, size, margin).scale / fitted.scale,
    center: { x: (left + right) / 2, y: (top + bottom) / 2 },
  }
}

/** Zooms by the factor, within the limits. What is at the given pixel stays there. */
export function zoomAround(fitted: Transform, zoom: Zoom | null, size: Size, pixel: Point, factor: number) {
  const before = zoomed(fitted, zoom, size)
  const maxScale = Math.max(MAX_PIXELS_PER_KM, fitted.scale)
  const scale = Math.min(Math.max(before.scale * factor, fitted.scale * MIN_FACTOR), maxScale)
  if (scale === before.scale) return zoom
  return {
    factor: scale / fitted.scale,
    center: {
      x: (pixel.x - before.x) / before.scale + (size.width / 2 - pixel.x) / scale,
      y: (pixel.y - before.y) / before.scale + (size.height / 2 - pixel.y) / scale,
    },
  }
}

/** Moves the drawing by pixels. */
export function pan(fitted: Transform, zoom: Zoom | null, size: Size, by: Point): Zoom {
  const { scale, x, y } = zoomed(fitted, zoom, size)
  return {
    factor: zoom?.factor ?? 1,
    center: { x: (size.width / 2 - by.x - x) / scale, y: (size.height / 2 - by.y - y) / scale },
  }
}

/** Moves the center into the bounds, so that the drawing can't get out of sight. */
export function limitCenter(zoom: Zoom | null, { left, right, top, bottom }: Bounds): Zoom | null {
  if (!zoom) return null
  const { x, y } = zoom.center
  return { ...zoom, center: { x: Math.min(Math.max(x, left), right), y: Math.min(Math.max(y, top), bottom) } }
}

/** One notch of a mouse wheel is usually 100 pixels or 3 lines. */
const PIXELS_PER_LINE = 33
const PIXELS_PER_PAGE = 800

/** The factor for a wheel event. It is exponential, so that turning the wheel back leads to the same scale again. */
export function wheelFactor({ deltaY, deltaMode, ctrlKey }: Pick<WheelEvent, 'deltaY' | 'deltaMode' | 'ctrlKey'>) {
  const pixels = deltaY * [1, PIXELS_PER_LINE, PIXELS_PER_PAGE][deltaMode]
  // Pinching on a touchpad has much smaller deltas. The limit is for a real wheel turned while holding Ctrl.
  const exponent = ctrlKey ? Math.min(Math.max(pixels / 100, -0.25), 0.25) : pixels / 500
  return Math.exp(-exponent)
}
