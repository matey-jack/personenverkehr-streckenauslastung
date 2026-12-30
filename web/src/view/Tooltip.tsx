import type { ReadonlySignal, Signal } from '@preact/signals'
import type { Network, Run } from '../data/model.ts'
import type { Size } from '../geo/fit.ts'
import type { Point } from '../geo/project.ts'
import type { HopPath } from '../network/hops.ts'
import { type RoutesOnSections, routesOn } from '../network/routesOn.ts'

/** Between the mouse and the tooltip, in pixels. */
const OFFSET = 12

/**
 * What the tooltip is about. The hops are those of the selected route span at the mouse: usually one, but it can use a
 * line section twice. With `passed`, the mouse is over this station.
 */
export type Subject = { sections: Run } | { station: string } | { hops: HopPath[]; passed?: number }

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
  network: Network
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
  // At the mouse, it would cover the hop that is highlighted.
  const corner = { bottom: 0, ...(mouse.x < size.width / 2 ? { right: 0 } : { left: 0 }) }
  return (
    <div class="tooltip" role="tooltip" style={'hops' in subject ? corner : { ...horizontal, ...vertical }}>
      {'station' in subject && subject.station}
      {'sections' in subject && <RouteNames {...routesOn(network, subject.sections)} />}
      {'hops' in subject &&
        subject.hops.map((hop) => (
          <Hop key={`${hop.from}-${hop.to}`} network={network} hop={hop} hovered={subject.passed} />
        ))}
    </div>
  )
}

function Hop({ network: { nodes }, hop, hovered }: { network: Network; hop: HopPath; hovered?: number }) {
  const { from, to, passed, secs } = hop
  return (
    <div class="hop">
      <strong>
        {nodes[from].name} – {nodes[to].name}
      </strong>
      {passed.length > 0 && (
        <>
          <div>passing without a stop:</div>
          <ol>
            {passed.map((node) => (
              <li key={node}>{node === hovered ? <strong>{nodes[node].name}</strong> : nodes[node].name}</li>
            ))}
          </ol>
        </>
      )}
      <div>Travel time of the path: {Math.round(secs / 60)} min</div>
    </div>
  )
}

function RouteNames({ routesOfSpans, otherRoutes }: RoutesOnSections) {
  return (
    <>
      {routesOfSpans.length > 0 && <Names names={routesOfSpans} />}
      {routesOfSpans.length > 0 && otherRoutes.length > 0 && <hr />}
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
