import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { Infrastructure } from '../data/model.ts'
import type { Size, Transform } from '../geo/fit.ts'
import type { Point } from '../geo/project.ts'
import { hitTest } from '../infrastructure/hitTest.ts'
import { chainsByStyle } from '../infrastructure/layout.ts'
import type { Viewer } from '../state.ts'
import { drawMap } from './drawMap.ts'
import { Legend } from './Legend.tsx'
import { Tooltip } from './Tooltip.tsx'
import { TooltipState } from './tooltipState.ts'
import { useZoom } from './useZoom.ts'

/** Of the buttons. */
const ZOOM_FACTOR = 1.5

interface MapProps {
  viewer: Viewer
  infrastructure: Infrastructure
}

export function InfrastructureMap({ viewer, infrastructure }: MapProps) {
  const container = useRef<HTMLDivElement>(null)
  const { size, fitted } = viewer
  useLayoutEffect(() => {
    if (!container.current) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      size.value = { width, height }
    })
    observer.observe(container.current)
    return () => observer.disconnect()
  }, [size])

  return (
    <div class="map" ref={container}>
      {size.value && fitted.value && (
        <Drawing viewer={viewer} infrastructure={infrastructure} size={size.value} fitted={fitted.value} />
      )}
    </div>
  )
}

function Drawing({ viewer, infrastructure, size, fitted }: MapProps & { size: Size; fitted: Transform }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [tooltip] = useState(() => new TooltipState())
  const { zoom } = viewer
  const { transform, zoomBy, handlers } = useZoom(zoom, fitted, infrastructure.corners, size)
  const styles = useMemo(() => chainsByStyle(infrastructure), [infrastructure])
  const highlightedLine = viewer.highlightedLine.value
  const selectedSection = viewer.selectedSection.value
  const found = viewer.found.value
  const foundPoint = found && 'point' in found ? found.point : null

  useLayoutEffect(() => {
    const element = canvas.current
    const context = element?.getContext('2d')
    if (!element || !context) return
    const ratio = window.devicePixelRatio
    const [width, height] = [Math.round(size.width * ratio), Math.round(size.height * ratio)]
    // Setting the size is slow, even to the same value.
    if (element.width !== width) element.width = width
    if (element.height !== height) element.height = height
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    drawMap(context, { infrastructure, styles, highlightedLine, selectedSection, foundPoint }, transform, size)
  }, [
    infrastructure,
    styles,
    highlightedLine,
    selectedSection,
    foundPoint,
    size,
    transform.scale,
    transform.x,
    transform.y,
  ])
  // Something else is at the place of the tooltip then.
  useLayoutEffect(() => () => tooltip.hide(), [tooltip, infrastructure, size, zoom.value])

  const hitAt = (pixel: Point) => hitTest(infrastructure, transform, pixel)
  return (
    <>
      <canvas
        ref={canvas}
        aria-label="Map of the German railway infrastructure"
        {...handlers}
        onMouseMove={(event) => {
          if (event.buttons !== 0) return // The map is being dragged.
          const pixel = pixelOf(event)
          const hit = hitAt(pixel)
          event.currentTarget.classList.toggle('clickable', hit !== null && 'section' in hit)
          if (!hit) tooltip.leave()
          else if ('point' in hit) tooltip.hover(hit, pixel)
          else tooltip.hover({ bundle: infrastructure.sections[hit.section].bundle }, pixel)
        }}
        onMouseLeave={() => tooltip.leave()}
        onClick={(event) => {
          const hit = hitAt(pixelOf(event))
          if (!hit) viewer.clear()
          else if ('section' in hit) viewer.select(hit.section)
        }}
      />
      <Tooltip infrastructure={infrastructure} tooltip={tooltip} size={size} />
      <div class="zoom-buttons">
        <button type="button" aria-label="Zoom in" onClick={() => zoomBy(ZOOM_FACTOR)}>
          +
        </button>
        <button type="button" aria-label="Zoom out" onClick={() => zoomBy(1 / ZOOM_FACTOR)}>
          −
        </button>
        <button
          type="button"
          disabled={zoom.value === null}
          onClick={() => {
            zoom.value = null
          }}
        >
          Germany
        </button>
      </div>
      <Legend />
    </>
  )
}

/** Where the mouse is on the map. */
function pixelOf(event: MouseEvent & { currentTarget: Element }): Point {
  const { x, y } = event.currentTarget.getBoundingClientRect()
  return { x: event.clientX - x, y: event.clientY - y }
}
