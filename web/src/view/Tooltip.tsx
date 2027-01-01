import { useLayoutEffect, useRef } from 'preact/hooks'
import type { Infrastructure } from '../data/model.ts'
import type { Size } from '../geo/fit.ts'
import { placeAtMouse } from '../geo/place.ts'
import { formatElectrification, formatSpeed, formatTracks, formatValue } from '../infrastructure/format.ts'
import { pointsAt } from '../infrastructure/hitTest.ts'
import type { TooltipState } from './tooltipState.ts'

interface TooltipProps {
  infrastructure: Infrastructure
  tooltip: TooltipState
  /** Of the map. */
  size: Size
}

/** Takes the state and not its value, so that moving the mouse doesn't render the map again. */
export function Tooltip({ infrastructure, tooltip, size }: TooltipProps) {
  const box = useRef<HTMLDivElement>(null)
  const shown = tooltip.shown.value
  useLayoutEffect(() => {
    if (!box.current || !shown) return
    const { offsetWidth: width, offsetHeight: height, style } = box.current
    const { x, y } = placeAtMouse(shown.mouse, { width, height }, size)
    style.left = `${x}px`
    style.top = `${y}px`
  }, [shown, size])
  if (!shown) return null
  const { place } = shown
  return (
    <div class="tooltip" role="tooltip" ref={box}>
      {'point' in place ? (
        <PointTooltip infrastructure={infrastructure} point={place.point} />
      ) : (
        <SectionTooltip infrastructure={infrastructure} bundle={place.bundle} />
      )}
    </div>
  )
}

/** Names all operational points at this place, because only one of them can be seen. */
function PointTooltip({ infrastructure, point }: { infrastructure: Infrastructure; point: number }) {
  return pointsAt(infrastructure, point).map((i) => (
    <div key={i}>
      <strong>{infrastructure.points[i].opName}</strong> ({infrastructure.points[i].opType})
    </div>
  ))
}

function SectionTooltip({ infrastructure, bundle }: { infrastructure: Infrastructure; bundle: number }) {
  const { points, sections, bundles } = infrastructure
  return bundles[bundle].map((i) => {
    const section = sections[i]
    return (
      <div key={i} class="tooltip-section">
        <strong>Line {section.lineId}</strong>
        <div>
          {points[section.start].opName} – {points[section.end].opName}
        </div>
        <div>
          {formatValue(section.lengthOfSectionOfLine, 'km')}, {formatSpeed(section.maximumPermittedSpeed)},{' '}
          {formatTracks(section.trackCount)}
        </div>
        <div>{formatElectrification(section.contactLineSystemType)}</div>
      </div>
    )
  })
}
