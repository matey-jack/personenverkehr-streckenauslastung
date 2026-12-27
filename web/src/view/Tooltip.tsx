import type { ReadonlySignal, Signal } from '@preact/signals'
import type { RegionalNetwork, Run } from '../data/model.ts'
import type { Size } from '../geo/fit.ts'
import type { Point } from '../geo/project.ts'
import { type Services, servicesOn } from '../network/services.ts'

/** Between the mouse and the tooltip, in pixels. */
const OFFSET = 12

/** What the tooltip is about. */
type Subject = { sections: Run } | { station: string }

export interface Hovered {
  subject: Subject
  /** Where the mouse is in the graph, in pixels. */
  mouse: Point
}

/** The handler for the mouse moving over an element of the svg element that has a tooltip. */
export function showTooltip(hovered: Signal<Hovered | null>, subject: Subject) {
  return (event: MouseEvent & { currentTarget: SVGElement }) => {
    event.stopPropagation() // Everywhere else, the graph hides the tooltip.
    const graph = event.currentTarget.ownerSVGElement?.getBoundingClientRect()
    if (graph) hovered.value = { subject, mouse: { x: event.clientX - graph.x, y: event.clientY - graph.y } }
  }
}

interface TooltipProps {
  network: RegionalNetwork
  hovered: ReadonlySignal<Hovered | null>
  /** Of the graph. */
  size: Size
}

/** Takes the signal and not its value, so that moving the mouse doesn't render the whole graph again. */
export function Tooltip({ network, hovered, size }: TooltipProps) {
  if (!hovered.value) return null
  const { subject, mouse } = hovered.value
  // On the side of the mouse with more space. Preact doesn't add the unit to numbers.
  const px = (distance: number) => `${distance + OFFSET}px`
  const horizontal = mouse.x < size.width / 2 ? { left: px(mouse.x) } : { right: px(size.width - mouse.x) }
  const vertical = mouse.y < size.height / 2 ? { top: px(mouse.y) } : { bottom: px(size.height - mouse.y) }
  return (
    <div class="tooltip" role="tooltip" style={{ ...horizontal, ...vertical }}>
      {'station' in subject ? (
        <>{subject.station}</>
      ) : (
        <ServiceNames {...servicesOn(network, subject.sections)} />
      )}
    </div>
  )
}

function ServiceNames({ routeCores, otherRoutes }: Services) {
  return (
    <>
      {routeCores.length > 0 && <Names names={routeCores} />}
      {routeCores.length > 0 && otherRoutes.length > 0 && <hr />}
      {otherRoutes.length > 0 && <Names names={otherRoutes} />}
    </>
  )
}

function Names({ names }: { names: string[] }) {
  return (
    <ul>
      {names.map((name) => (
        <li key={name}>{name}</li>
      ))}
    </ul>
  )
}
