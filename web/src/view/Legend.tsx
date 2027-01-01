import { useLayoutEffect, useRef } from 'preact/hooks'
import {
  DASH,
  DOUBLE_TRACK_WIDTH,
  POINT_STYLES,
  SINGLE_TRACK_WIDTH,
  SPEED_CLASSES,
  UNKNOWN_SPEED_COLOR,
} from '../infrastructure/style.ts'
import { drawPoints } from './drawMap.ts'

const SAMPLE_COLOR = '#333'

export function Legend() {
  return (
    <details class="legend" open>
      <summary>Legend</summary>
      <h2>Maximum speed in km/h</h2>
      <ul>
        {SPEED_CLASSES.map(({ limit, color }, i) => (
          <li key={limit}>
            <LineSample color={color} width={DOUBLE_TRACK_WIDTH} />
            {i === 0 ? `up to ${limit}` : `over ${SPEED_CLASSES[i - 1].limit}, up to ${limit}`}
          </li>
        ))}
        <li>
          <LineSample color={UNKNOWN_SPEED_COLOR} width={DOUBLE_TRACK_WIDTH} />
          unknown
        </li>
      </ul>
      <h2>Tracks and electrification</h2>
      <ul>
        <li>
          <LineSample color={SAMPLE_COLOR} width={SINGLE_TRACK_WIDTH} />
          one track
        </li>
        <li>
          <LineSample color={SAMPLE_COLOR} width={DOUBLE_TRACK_WIDTH} />
          two tracks
        </li>
        <li>
          <LineSample color={SAMPLE_COLOR} width={DOUBLE_TRACK_WIDTH} dashed />
          not electrified
        </li>
      </ul>
      <h2>Operational points</h2>
      <ul>
        {Object.keys(POINT_STYLES).map((opType) => (
          <li key={opType}>
            <PointSample opType={opType} />
            {opType === 'switch' ? 'switch (when zoomed in)' : opType}
          </li>
        ))}
      </ul>
    </details>
  )
}

function LineSample({ color, width, dashed }: { color: string; width: number; dashed?: boolean }) {
  return (
    <svg width="28" height="14" aria-hidden="true">
      <line
        x1="0"
        y1="7"
        x2="28"
        y2="7"
        stroke={color}
        stroke-width={width}
        stroke-dasharray={dashed ? DASH.join(' ') : undefined}
      />
    </svg>
  )
}

const POINT_SAMPLE = { width: 28, height: 14, radius: 5 }

function PointSample({ opType }: { opType: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const { width, height, radius } = POINT_SAMPLE
  useLayoutEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (!context) return
    const ratio = context.canvas.width / width
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    drawPoints(context, opType, [{ x: width / 2, y: height / 2 }], radius)
  }, [opType])
  return (
    <canvas ref={canvas} width={2 * width} height={2 * height} style={{ width: `${width}px`, height: `${height}px` }} />
  )
}
