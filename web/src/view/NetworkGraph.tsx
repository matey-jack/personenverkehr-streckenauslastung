import { type Signal, useSignal } from '@preact/signals'
import { useLayoutEffect, useMemo, useRef } from 'preact/hooks'
import type { Network, NetworkKind } from '../data/model.ts'
import { apply, fitInto, type Size } from '../geo/fit.ts'
import type { Point } from '../geo/project.ts'
import type { Highlight } from '../network/highlight.ts'
import { type Lane, layOutLanes, layOutPieces, type Piece } from '../network/layout.ts'
import type { ShownNetwork, ShownStation, StationKind } from '../network/select.ts'
import type { Viewer } from '../state.ts'
import { type Hovered, showTooltip, Tooltip } from './Tooltip.tsx'
import { useZoom } from './useZoom.ts'

/** Around the outermost stations, in pixels. */
const MARGIN = 24

/** Between the middles of route spans drawn side by side, in pixels. */
const LANE_DISTANCE = 4

/** Of the buttons. */
const ZOOM_FACTOR = 1.5

const RADIUS: Record<StationKind, number> = { hub: 7, junction: 4, terminal: 4, 'stopping-station': 2 }
/**
 * Of the invisible circles around junctions and terminals, which are hard to hit between the wide targets of the lines.
 * The stopping stations have none: they are so close to each other that they would hide the targets of the lines.
 */
const TARGET_RADIUS = 9
/** The later ones are drawn over the earlier ones. */
const DRAWING_ORDER: StationKind[] = ['stopping-station', 'terminal', 'junction', 'hub']

const LABELS: Record<NetworkKind, string> = {
  regional: 'Network of the regional routes stopping at the selected hub stations',
  'long-distance': 'Network of the long-distance routes',
}

interface GraphProps {
  viewer: Viewer
  network: Network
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

function Drawing({ viewer, network, shown, highlight, size, hovered }: DrawingProps) {
  const { nodes } = network
  const { kind, zoom } = viewer
  // Not only the nodes and path ends: on a curved line, the stopping stations between them can be far outside of their area.
  const points = shown.stations.map(({ node }) => nodes[node].position)
  const { transform, zoomBy, handlers } = useZoom(zoom, fitInto(points, size, MARGIN), points, size)
  const stations = shown.stations
    .toSorted((a, b) => DRAWING_ORDER.indexOf(a.kind) - DRAWING_ORDER.indexOf(b.kind))
    .map((station) => {
      const { name, position } = nodes[station.node]
      return { station, name, position: apply(transform, position) }
    })
  // Preact skips an element that is the same object as before. So zooming, which only changes the transform around the
  // lines, doesn't render hundreds of them again.
  const lines = useMemo(
    () => (
      <>
        <Pieces pieces={layOutPieces(network, shown.ranges)} hovered={hovered} />
        {highlight && <Coverage pieces={layOutPieces(network, highlight.coverage)} />}
      </>
    ),
    [network, shown, highlight, hovered],
  )
  // Their distance is fixed on the screen, so these few do change when zooming.
  const lanes = highlight ? layOutLanes(network, highlight.paths, LANE_DISTANCE / transform.scale) : []
  return (
    <>
      {/* Not a title element, which the browser would show as a second tooltip. */}
      {/* biome-ignore lint/a11y/useSemanticElements: there is no group element in SVG that could have a size. */}
      <svg
        width={size.width}
        height={size.height}
        class={highlight ? 'dimmed' : undefined}
        role="group"
        aria-label={LABELS[kind]}
        {...handlers}
        onWheel={(event) => {
          handlers.onWheel(event)
          hovered.value = null // Something else is under the mouse now.
        }}
      >
        <g transform={`translate(${transform.x} ${transform.y}) scale(${transform.scale})`}>
          {lines}
          <Lanes lanes={lanes} />
        </g>
        {/* Below all visible circles, so that they don't cover those of other stations. */}
        {stations
          .filter(({ station: { kind } }) => kind === 'junction' || kind === 'terminal')
          .map(({ station, name, position }) => (
            // biome-ignore lint/a11y/noStaticElementInteractions: it only shows more information.
            <circle
              key={station.node}
              class="station-target"
              cx={position.x}
              cy={position.y}
              r={TARGET_RADIUS}
              onMouseMove={showTooltip(hovered, { station: name })}
            />
          ))}
        {stations.map(({ station, name, position }) => (
          <Station
            key={station.node}
            viewer={viewer}
            station={station}
            name={name}
            highlighted={highlight?.stations.has(station.node) ?? false}
            position={position}
            hovered={hovered}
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
  pieces: Piece[]
  hovered: Signal<Hovered | null>
}

function Pieces({ pieces, hovered }: PiecesProps) {
  return (
    <g>
      {pieces.map(({ sections, start, end }) => {
        const ends = { x1: start.x, y1: start.y, x2: end.x, y2: end.y }
        return (
          <g key={`${sections.line}-${sections.from}`}>
            <line class="line" {...ends} />
            {/* biome-ignore lint/a11y/noStaticElementInteractions: it only shows more information. */}
            <line class="hover-target" {...ends} onMouseMove={showTooltip(hovered, { sections })} />
          </g>
        )
      })}
    </g>
  )
}

/** Drawn over the lines, but the mouse reaches the targets of the lines through it. */
function Coverage({ pieces }: { pieces: Piece[] }) {
  return (
    <g>
      {pieces.map(({ sections, start, end }) => (
        <line
          key={`${sections.line}-${sections.from}`}
          class="coverage color-0"
          x1={start.x}
          y1={start.y}
          x2={end.x}
          y2={end.y}
        />
      ))}
    </g>
  )
}

/** The paths of the colored route spans. Like the coverage, it lets the mouse through. */
function Lanes({ lanes }: { lanes: Lane[] }) {
  return (
    <g>
      {lanes.map(({ section: { line, i, colors }, color, start, end }) => (
        <line
          key={`${line}-${i}-${color}`}
          class={`path color-${color}${colors.length > 1 ? ' shared' : ''}`}
          x1={start.x}
          y1={start.y}
          x2={end.x}
          y2={end.y}
        />
      ))}
    </g>
  )
}

interface StationProps {
  viewer: Viewer
  station: ShownStation
  name: string
  highlighted: boolean
  position: Point
  hovered: Signal<Hovered | null>
}

function Station({ viewer, station: { node, kind, addsRoute }, name, highlighted, position, hovered }: StationProps) {
  const circle = (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only shows more information.
    <circle
      class={highlighted ? `${kind} on-route` : kind}
      cx={position.x}
      cy={position.y}
      r={RADIUS[kind]}
      role={kind === 'hub' ? undefined : 'img'} // The button around a hub station has the name.
      aria-label={kind === 'hub' ? undefined : name}
      onMouseMove={showTooltip(hovered, { station: name })}
    />
  )
  if (kind !== 'hub') return circle
  const selected = viewer.selectedHubs.value.includes(node)
  const add = () => {
    if (!addsRoute) return
    viewer.addHub(node)
    hovered.value = null // The station moves away from the mouse.
  }
  return (
    // biome-ignore lint/a11y/useSemanticElements: there is no button element in SVG.
    <g
      class="hub-button"
      role="button"
      tabindex={addsRoute || selected ? 0 : undefined} // In SVG, attribute names are case-sensitive.
      aria-label={name}
      aria-pressed={selected}
      aria-disabled={!addsRoute}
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
