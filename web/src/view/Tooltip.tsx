import type { ReadonlySignal } from '@preact/signals'
import type { RegionalNetwork, Run } from '../data/model.ts'
import type { Size } from '../geo/fit.ts'
import type { Point } from '../geo/project.ts'
import { servicesOn } from '../network/services.ts'

/** Between the mouse and the tooltip, in pixels. */
const OFFSET = 12

export interface Hovered {
  sections: Run
  /** Where the mouse is in the graph, in pixels. */
  mouse: Point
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
  const { sections, mouse } = hovered.value
  const { routeCores, otherRoutes } = servicesOn(network, sections)
  // On the side of the mouse with more space. Preact doesn't add the unit to numbers.
  const px = (distance: number) => `${distance + OFFSET}px`
  const horizontal = mouse.x < size.width / 2 ? { left: px(mouse.x) } : { right: px(size.width - mouse.x) }
  const vertical = mouse.y < size.height / 2 ? { top: px(mouse.y) } : { bottom: px(size.height - mouse.y) }
  return (
    <div class="tooltip" role="tooltip" style={{ ...horizontal, ...vertical }}>
      {routeCores.length > 0 && <Names names={routeCores} />}
      {routeCores.length > 0 && otherRoutes.length > 0 && <hr />}
      {otherRoutes.length > 0 && <Names names={otherRoutes} />}
    </div>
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
