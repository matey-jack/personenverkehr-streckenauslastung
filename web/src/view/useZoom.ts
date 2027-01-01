import type { Signal } from '@preact/signals'
import { useRef } from 'preact/hooks'
import { boundsOf, type Size, type Transform } from '../geo/fit.ts'
import type { Point } from '../geo/project.ts'
import { limitCenter, pan, wheelFactor, type Zoom, zoomAround, zoomed } from '../geo/zoom.ts'

/** How far the mouse has to move with the button pressed until this is not a click anymore, in pixels. */
const DRAG_THRESHOLD = 4

interface Drag {
  pointer: number
  last: Point
  /** Whether it has passed the threshold. */
  started: boolean
}

/**
 * The transform to draw with, and the event handlers of the element with the drawing that change it.
 * @param reachable the points between which the middle of the drawing can be moved, in kilometres
 */
export function useZoom(zoom: Signal<Zoom | null>, fitted: Transform, reachable: Point[], size: Size) {
  const drag = useRef<Drag | null>(null)
  const ignoreClick = useRef(false)
  const bounds = boundsOf(reachable)
  // Read on each event, because there can be several of them before the next rendering.
  const current = () => limitCenter(zoom.value, bounds)

  const zoomBy = (factor: number, pixel: Point = { x: size.width / 2, y: size.height / 2 }) => {
    zoom.value = zoomAround(fitted, current(), size, pixel, factor)
  }
  const endDrag = () => {
    drag.current = null
  }

  const handlers = {
    onWheel(event: WheelEvent & { currentTarget: Element }) {
      event.preventDefault() // Ctrl+wheel would zoom the page.
      const { x, y } = event.currentTarget.getBoundingClientRect()
      zoomBy(wheelFactor(event), { x: event.clientX - x, y: event.clientY - y })
    },
    onPointerDown(event: PointerEvent) {
      if (!event.isPrimary || event.button !== 0) return
      ignoreClick.current = false
      drag.current = { pointer: event.pointerId, last: { x: event.clientX, y: event.clientY }, started: false }
    },
    onPointerMove(event: PointerEvent & { currentTarget: Element }) {
      if (drag.current?.pointer !== event.pointerId) return
      // Before the pointer is captured, it can be released outside of the drawing.
      if (event.buttons === 0) return endDrag()
      const { last, started } = drag.current
      const by = { x: event.clientX - last.x, y: event.clientY - last.y }
      if (!started) {
        if (Math.hypot(by.x, by.y) < DRAG_THRESHOLD) return
        // Not earlier, because this redirects the click to the element with the drawing.
        event.currentTarget.setPointerCapture(event.pointerId)
        ignoreClick.current = true
      }
      drag.current = { pointer: event.pointerId, last: { x: event.clientX, y: event.clientY }, started: true }
      zoom.value = pan(fitted, current(), size, by)
    },
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
    onClickCapture(event: MouseEvent) {
      if (ignoreClick.current) event.stopPropagation()
      ignoreClick.current = false
    },
  }
  return { transform: zoomed(fitted, current(), size), zoomBy, handlers }
}
