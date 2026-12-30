import { useLayoutEffect, useRef } from 'preact/hooks'
import type { Network, Run } from '../data/model.ts'
import { apply, type Size, type Transform } from '../geo/fit.ts'
import { placeAtMouse, placeBesidePath } from '../geo/place.ts'
import type { Point } from '../geo/project.ts'
import { hopsAt, type Place, type SelectedSpan } from '../network/highlight.ts'
import type { HopPath } from '../network/hops.ts'
import { type NamedRoutes, routesOn } from '../network/routesOn.ts'
import type { Viewer } from '../state.ts'
import type { TooltipState } from './tooltipState.ts'

/** The handler for the mouse moving over an element of the svg element that has a tooltip. */
export function showTooltip(tooltip: TooltipState, place: Place) {
  return (event: MouseEvent & { currentTarget: SVGElement }) => {
    event.stopPropagation() // Everywhere else, the mouse leaves the tooltip.
    tooltip.hover(place, mouseIn(event))
  }
}

/** The handler for a click on such an element. */
export function stickTooltip(tooltip: TooltipState, place: Place) {
  return (event: MouseEvent & { currentTarget: SVGElement }) => tooltip.stick(place, mouseIn(event))
}

/** Relative to the graph, in pixels. */
function mouseIn(event: MouseEvent & { currentTarget: SVGElement }): Point {
  const graph = event.currentTarget.ownerSVGElement?.getBoundingClientRect()
  return { x: event.clientX - (graph?.x ?? 0), y: event.clientY - (graph?.y ?? 0) }
}

interface TooltipsProps {
  viewer: Viewer
  network: Network
  /** Ascending. Only these can be selected. */
  shownRoutes: number[]
  selected?: SelectedSpan
  tooltip: TooltipState
  transform: Transform
  /** Of the graph. */
  size: Size
}

/**
 * The tooltip at the mouse, and on the path of the selected route span, another one about the hop. Takes the state and
 * not its value, so that moving the mouse doesn't render the whole graph again.
 */
export function Tooltips({ viewer, network, shownRoutes, selected, tooltip, transform, size }: TooltipsProps) {
  const box = useRef<HTMLDivElement>(null)
  const shown = tooltip.shown.value
  const hops = shown ? hopsAt(selected, shown.place) : []
  // Only when it appears: if a click in it selects another route, it must not move away from the mouse.
  useLayoutEffect(() => {
    if (!box.current || !shown) return
    const { offsetWidth: width, offsetHeight: height, style } = box.current
    const path = hops
      .flatMap((hop) => hop.sections)
      .map(({ line, i }): [Point, Point] => {
        const { nodes } = network.lines[line]
        const pixelOf = (node: number) => apply(transform, network.nodes[node].position)
        return [pixelOf(nodes[i]), pixelOf(nodes[i + 1])]
      })
    const { x, y } =
      path.length > 0
        ? placeBesidePath(path, shown.mouse, { width, height }, size)
        : placeAtMouse(shown.mouse, { width, height }, size)
    style.left = `${x}px`
    style.top = `${y}px`
  }, [shown])
  if (!shown) return null
  const { place, mouse } = shown
  return (
    <>
      {hops.length > 0 && (
        // In a corner, because at the mouse, it would cover the hop that is highlighted.
        <div
          class="tooltip"
          role="tooltip"
          style={{ bottom: 0, ...(mouse.x < size.width / 2 ? { right: 0 } : { left: 0 }) }}
        >
          {hops.map((hop) => (
            <Hop
              key={`${hop.from}-${hop.to}`}
              network={network}
              hop={hop}
              hovered={'node' in place ? place.node : undefined}
            />
          ))}
        </div>
      )}
      {'node' in place && hops.length === 0 && (
        <div class="tooltip" role="tooltip" ref={box}>
          {network.nodes[place.node].name}
        </div>
      )}
      {'sections' in place && (
        // biome-ignore lint/a11y/useSemanticElements: a fieldset is for forms.
        <div
          class="tooltip routes"
          role="group"
          aria-label="Routes on this line section"
          ref={box}
          onMouseMove={(event) => {
            event.stopPropagation()
            tooltip.keep()
          }}
        >
          <Routes viewer={viewer} network={network} shownRoutes={shownRoutes} sections={place.sections} />
        </div>
      )}
    </>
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

interface RoutesProps {
  viewer: Viewer
  network: Network
  shownRoutes: number[]
  sections: Run
}

function Routes({ viewer, network, shownRoutes, sections }: RoutesProps) {
  const { routesOfSpans, otherRoutes } = routesOn(network, sections)
  const list = (entries: NamedRoutes[]) => (
    <ul>
      {entries.map(({ name, routes }) => {
        // If several have the name, the list shows them next to each other, so that the user can choose another one there.
        const candidates = routes.filter((route) => shownRoutes.includes(route))
        const selected = candidates.find((route) => viewer.isSelectedOn(route, sections))
        const route = selected ?? candidates[0]
        return (
          <li key={name}>
            {route === undefined ? (
              <span class="not-shown">{name}</span>
            ) : (
              <button
                type="button"
                class="tooltip-route"
                aria-pressed={selected !== undefined}
                onClick={() => viewer.toggleRouteOn(route, sections)}
              >
                {name}
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
  return (
    <>
      {routesOfSpans.length > 0 && list(routesOfSpans)}
      {routesOfSpans.length > 0 && otherRoutes.length > 0 && <hr />}
      {otherRoutes.length > 0 && list(otherRoutes)}
    </>
  )
}
