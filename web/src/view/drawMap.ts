import type { Infrastructure } from '../data/model.ts'
import { apply, type Size, type Transform } from '../geo/fit.ts'
import type { Point } from '../geo/project.ts'
import { type chainsByStyle, isInSight, segmentOf } from '../infrastructure/layout.ts'
import {
  DASH,
  DOUBLE_TRACK_WIDTH,
  isPointShown,
  type LineStyle,
  POINT_STYLES,
  pointRadius,
  pointStyle,
  type Shape,
} from '../infrastructure/style.ts'

const POINT_COLOR = '#333'
const LINE_BAND = { color: '#bcdcff', width: 14 }
const SECTION_BAND = { color: '#4da3ff', width: 14 }
const FOUND_RING = { color: '#0a6ee0', width: 3, radius: 13 }

/** Operational points with a smaller radius are drawn as plain dots, because their shape could not be seen. */
const MIN_SHAPE_RADIUS = 2.5

export interface MapContent {
  infrastructure: Infrastructure
  styles: ReturnType<typeof chainsByStyle>
  /** The number of a line. */
  highlightedLine: string | null
  selectedSection: number | null
  foundPoint: number | null
}

export function drawMap(context: CanvasRenderingContext2D, content: MapContent, transform: Transform, size: Size) {
  const { infrastructure, styles, highlightedLine, selectedSection, foundPoint } = content
  const { points, sections, lines } = infrastructure
  context.clearRect(0, 0, size.width, size.height)
  context.lineCap = 'round'
  context.lineJoin = 'round'

  const drawBand = (indexes: number[], { color, width }: { color: string; width: number }) => {
    const paths = indexes.map((i) => segmentOf(infrastructure, sections[i], transform))
    stroke(context, paths, { color, width, dashed: false }, size)
  }
  if (highlightedLine !== null) drawBand(lines.get(highlightedLine) ?? [], LINE_BAND)
  if (selectedSection !== null) drawBand([selectedSection], SECTION_BAND)

  context.lineCap = 'butt'
  for (const { style, chains } of styles) {
    const paths = chains.map((chain) => chain.flatMap((section) => segmentOf(infrastructure, section, transform)))
    stroke(context, paths, style, size)
  }

  const radius = pointRadius(transform.scale)
  const shown = points.flatMap(({ opType, position }) => {
    const pixel = apply(transform, position)
    return isPointShown(opType, transform.scale) && isInSight([pixel], size, radius) ? [{ opType, pixel }] : []
  })
  if (radius < MIN_SHAPE_RADIUS) {
    context.fillStyle = POINT_COLOR
    for (const { pixel } of shown) context.fillRect(pixel.x - radius, pixel.y - radius, 2 * radius, 2 * radius)
  } else {
    // The less important types first, so that the others are drawn over them.
    const order = ['', ...Object.keys(POINT_STYLES)].reverse()
    const byType = Map.groupBy(shown, ({ opType }) => (opType in POINT_STYLES ? opType : ''))
    for (const type of order) {
      const pixels = (byType.get(type) ?? []).map(({ pixel }) => pixel)
      drawPoints(context, type, pixels, radius)
    }
  }

  if (foundPoint !== null) {
    const { x, y } = apply(transform, points[foundPoint].position)
    context.strokeStyle = FOUND_RING.color
    context.lineWidth = FOUND_RING.width
    context.beginPath()
    context.arc(x, y, FOUND_RING.radius, 0, 2 * Math.PI)
    context.stroke()
  }
}

function stroke(context: CanvasRenderingContext2D, paths: Point[][], style: LineStyle, size: Size) {
  context.strokeStyle = style.color
  context.lineWidth = style.width
  context.setLineDash(style.dashed ? DASH : [])
  context.beginPath()
  for (const path of paths) {
    if (!isInSight(path, size, DOUBLE_TRACK_WIDTH)) continue
    context.moveTo(path[0].x, path[0].y)
    for (const { x, y } of path.slice(1)) context.lineTo(x, y)
  }
  context.stroke()
  context.setLineDash([])
}

/** Draws operational points of one type. [stationRadius] is the radius that a station would have. */
export function drawPoints(context: CanvasRenderingContext2D, opType: string, pixels: Point[], stationRadius: number) {
  const { shape, size } = pointStyle(opType)
  context.beginPath()
  for (const pixel of pixels) traceShape(context, shape, pixel, stationRadius * size)
  context.fillStyle = shape === 'ring' ? '#fff' : POINT_COLOR
  context.fill()
  if (shape !== 'ring') return
  context.strokeStyle = POINT_COLOR
  context.lineWidth = 1.5
  context.stroke()
}

function traceShape(context: CanvasRenderingContext2D, shape: Shape, { x, y }: Point, radius: number) {
  const trace = (corners: [number, number][]) => {
    corners.forEach(([dx, dy], i) => {
      if (i === 0) context.moveTo(x + dx * radius, y + dy * radius)
      else context.lineTo(x + dx * radius, y + dy * radius)
    })
    context.closePath()
  }
  if (shape === 'diamond')
    trace([
      [0, -1.2],
      [1.2, 0],
      [0, 1.2],
      [-1.2, 0],
    ])
  else if (shape === 'square')
    trace([
      [-0.9, -0.9],
      [0.9, -0.9],
      [0.9, 0.9],
      [-0.9, 0.9],
    ])
  else if (shape === 'triangle')
    trace([
      [0, -1.2],
      [1.1, 0.8],
      [-1.1, 0.8],
    ])
  else {
    context.moveTo(x + radius, y)
    context.arc(x, y, radius, 0, 2 * Math.PI)
  }
}
