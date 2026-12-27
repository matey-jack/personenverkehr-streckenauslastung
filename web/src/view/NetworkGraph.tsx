import { type Signal, useSignal } from '@preact/signals'
import { useLayoutEffect, useMemo, useRef } from 'preact/hooks'
import type { RegionalNetwork } from '../data/model.ts'
import { apply, fitInto, type Size } from '../geo/fit.ts'
import type { Point } from '../geo/project.ts'
import type { Highlight } from '../network/highlight.ts'
import { layOutSegments, type Piece } from '../network/layout.ts'
import type { ShownNetwork, ShownStation, StationKind } from '../network/select.ts'
import { addHub, selectedHubs, zoom } from '../state.ts'
import { type Hovered, Tooltip } from './Tooltip.tsx'
import { useZoom } from './useZoom.ts'

/** Around the outermost stations, in pixels. */
const MARGIN = 24

/** Of the buttons. */
const ZOOM_FACTOR = 1.5

const RADIUS: Record<StationKind, number> = { hub: 7, junction: 4, terminal: 4, stop: 2 }
/** The later ones are drawn over the earlier ones. */
const DRAWING_ORDER: StationKind[] = ['stop', 'terminal', 'junction', 'hub']

interface GraphProps {
  network: RegionalNetwork
  shown: ShownNetwork
  highlight: Highlight | null
}

export function NetworkGraph(props: GraphProps) {
  const container = useRef<HTMLDivElement>(null)
  const size = useSignal<Size | null>(null)
  const hovered = useSignal<Hovered | null>(null)
  const hideTooltip = () => {
    hovered.value = null
  }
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
    // biome-ignore lint/a11y/noStaticElementInteractions: it only hides the tooltip.
    <div class="graph" ref={container} onMouseMove={hideTooltip} onMouseLeave={hideTooltip}>
      {size.value && (
        <>
          <Drawing {...props} size={size.value} hovered={hovered} />
          <Tooltip network={props.network} hovered={hovered} size={size.value} />
        </>
      )}
    </div>
  )
}

interface DrawingProps extends GraphProps {
  size: Size
  hovered: Signal<Hovered | null>
}

function Drawing({ network, shown, highlight, size, hovered }: DrawingProps) {
  const { nodes } = network
  // Not only the nodes and path ends: on a curved line, the stops between them can be far outside of their area.
  const points = shown.stations.map(({ node }) => nodes[node].position)
  const highlighted = [...(highlight?.stations ?? [])].map((node) => nodes[node].position)
  const { transform, zoomBy, handlers } = useZoom(fitInto(points, size, MARGIN), [...points, ...highlighted], size)
  const stations = shown.stations.toSorted((a, b) => DRAWING_ORDER.indexOf(a.kind) - DRAWING_ORDER.indexOf(b.kind))
  // Preact skips an element that is the same object as before. So zooming, which only changes the transform around the
  // lines, doesn't render hundreds of them again.
  const lines = useMemo(
    () => (
      <>
        <Pieces class="line" pieces={layOutSegments(network, shown.ranges)} hovered={hovered} />
        {highlight && (
          <>
            <Pieces class="coverage" pieces={layOutSegments(network, highlight.coverage)} hovered={hovered} />
            <Pieces class="path" pieces={layOutSegments(network, highlight.paths)} hovered={hovered} />
          </>
        )}
      </>
    ),
    [network, shown, highlight, hovered],
  )
  return (
    <>
      {/* Not a title element, which the browser would show as a second tooltip. */}
      {/* biome-ignore lint/a11y/useSemanticElements: there is no group element in SVG that could have a size. */}
      <svg
        width={size.width}
        height={size.height}
        class={highlight ? 'dimmed' : undefined}
        role="group"
        aria-label="Network of the regional routes stopping at the selected hub stations"
        {...handlers}
        onWheel={(event) => {
          handlers.onWheel(event)
          hovered.value = null // Something else is under the mouse now.
        }}
      >
        <g transform={`translate(${transform.x} ${transform.y}) scale(${transform.scale})`}>{lines}</g>
        {stations.map((station) => (
          <Station
            key={station.node}
            station={station}
            name={nodes[station.node].name}
            highlighted={highlight?.stations.has(station.node) ?? false}
            position={apply(transform, nodes[station.node].position)}
          />
        ))}
      </svg>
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
          Fit
        </button>
      </div>
    </>
  )
}

interface PiecesProps {
  /** Of the visible lines. */
  class: string
  pieces: Piece[]
  hovered: Signal<Hovered | null>
}

function Pieces({ class: className, pieces, hovered }: PiecesProps) {
  return (
    <g>
      {pieces.map(({ sections, start, end }) => {
        const ends = { x1: start.x, y1: start.y, x2: end.x, y2: end.y }
        return (
          <g key={`${sections.line}-${sections.from}`}>
            <line class={className} {...ends} />
            {/* biome-ignore lint/a11y/noStaticElementInteractions: it only shows more information. */}
            <line
              class="hover-target"
              {...ends}
              onMouseMove={(event) => {
                event.stopPropagation() // Everywhere else, the graph hides the tooltip.
                const graph = event.currentTarget.ownerSVGElement?.getBoundingClientRect()
                if (graph)
                  hovered.value = { sections, mouse: { x: event.clientX - graph.x, y: event.clientY - graph.y } }
              }}
            />
          </g>
        )
      })}
    </g>
  )
}

interface StationProps {
  station: ShownStation
  name: string
  highlighted: boolean
  position: Point
}

function Station({ station: { node, kind, addsRouteCores }, name, highlighted, position }: StationProps) {
  const circle = (
    <circle class={highlighted ? `${kind} on-route` : kind} cx={position.x} cy={position.y} r={RADIUS[kind]}>
      <title>{name}</title>
    </circle>
  )
  if (kind !== 'hub') return circle
  const selected = selectedHubs.value.includes(node)
  const add = () => {
    if (addsRouteCores) addHub(node)
  }
  return (
    // biome-ignore lint/a11y/useSemanticElements: there is no button element in SVG.
    <g
      class="hub-button"
      role="button"
      tabindex={addsRouteCores || selected ? 0 : undefined} // In SVG, attribute names are case-sensitive.
      aria-label={name}
      aria-pressed={selected}
      aria-disabled={!addsRouteCores}
      onClick={add}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault() // The space key would scroll.
        add()
      }}
    >
      {circle}
    </g>
  )
}
