import { type Signal, useSignal } from '@preact/signals'
import { useLayoutEffect, useMemo, useRef } from 'preact/hooks'
import type { Network, NetworkKind } from '../data/model.ts'
import { apply, fitInto, type Size } from '../geo/fit.ts'
import type { Point } from '../geo/project.ts'
import type { Highlight } from '../network/highlight.ts'
import type { HopPath } from '../network/hops.ts'
import { type Lane, layOutLanes, layOutPieces, type Piece } from '../network/layout.ts'
import type { ShownNetwork, ShownStation, StationKind } from '../network/select.ts'
import type { Viewer } from '../state.ts'
import { type Hovered, type Subject, showTooltip, Tooltip } from './Tooltip.tsx'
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
  const selected = highlight?.selected
  // In the long-distance network, all stations look the same, so only those of the highlighted route are drawn over others.
  const drawingOrder =
    kind === 'regional'
      ? (station: ShownStation) => DRAWING_ORDER.indexOf(station.kind)
      : ({ node }: ShownStation) =>
          Number(highlight?.stations.has(node) ?? false) + Number(selected?.stops.has(node) ?? false)
  const stations = shown.stations
    .toSorted((a, b) => drawingOrder(a) - drawingOrder(b))
    .map((station) => {
      const { name, position } = nodes[station.node]
      return { station, name, position: apply(transform, position) }
    })
  // Preact skips an element that is the same object as before. So zooming, which only changes the transform around the
  // lines, doesn't render hundreds of them again.
  const lines = useMemo(
    () => (
      <>
        <Pieces pieces={layOutPieces(network, shown.ranges)} hops={highlight?.selected?.hops ?? []} hovered={hovered} />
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
          {selected && <HoveredHops lanes={lanes} hovered={hovered} />}
        </g>
        {/* Below all visible circles, so that they don't cover those of other stations. */}
        {stations
          .filter(({ station }) => kind === 'regional' && (station.kind === 'junction' || station.kind === 'terminal'))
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
        {stations.map(({ station, name, position }) => {
          const props = {
            station,
            name,
            highlighted: highlight?.stations.has(station.node) ?? false,
            position,
            hovered,
          }
          return kind === 'regional' ? (
            <Station key={station.node} viewer={viewer} {...props} />
          ) : (
            <LongDistanceStation key={station.node} selected={selected} {...props} />
          )
        })}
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
  /** Those of the selected route span. */
  hops: HopPath[]
  hovered: Signal<Hovered | null>
}

function Pieces({ pieces, hops, hovered }: PiecesProps) {
  const subjectOf = (sections: Piece['sections']): Subject => {
    const here = hops.filter((hop) => hop.sections.some(({ line, i }) => line === sections.line && i === sections.from))
    return here.length > 0 ? { hops: here } : { sections }
  }
  return (
    <g>
      {pieces.map(({ sections, start, end }) => {
        const ends = { x1: start.x, y1: start.y, x2: end.x, y2: end.y }
        return (
          <g key={`${sections.line}-${sections.from}`}>
            <line class="line" {...ends} />
            {/* biome-ignore lint/a11y/noStaticElementInteractions: it only shows more information. */}
            <line class="hover-target" {...ends} onMouseMove={showTooltip(hovered, subjectOf(sections))} />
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

/** The hops that the tooltip is about, as far as they are shown. It takes the signal for the same reason as the tooltip. */
function HoveredHops({ lanes, hovered }: { lanes: Lane[]; hovered: Signal<Hovered | null> }) {
  const subject = hovered.value?.subject
  if (!subject || !('hops' in subject)) return null
  const sections = subject.hops.flatMap((hop) => hop.sections)
  return (
    <g>
      {lanes
        .filter(({ section }) => sections.some(({ line, i }) => line === section.line && i === section.i))
        .map(({ section: { line, i }, start, end }) => (
          <line key={`${line}-${i}`} class="hovered-hop" x1={start.x} y1={start.y} x2={end.x} y2={end.y} />
        ))}
    </g>
  )
}

interface StationProps {
  station: ShownStation
  name: string
  highlighted: boolean
  position: Point
  hovered: Signal<Hovered | null>
}

/** Drawn the same for all kinds of station. It is filled if the selected route span stops there. */
function LongDistanceStation({
  selected,
  station: { node },
  name,
  highlighted,
  position,
  hovered,
}: StationProps & { selected: Highlight['selected'] }) {
  const isStop = selected?.stops.has(node) ?? false
  const hops = isStop ? [] : (selected?.hops.filter(({ passed }) => passed.includes(node)) ?? [])
  return (
    // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: it only shows more information, and nothing happens on a click.
    <circle
      class={`station${highlighted ? ' on-route' : ''}${isStop ? ' stop' : ''}`}
      cx={position.x}
      cy={position.y}
      r={RADIUS.hub}
      role="img"
      aria-label={name}
      onMouseMove={showTooltip(hovered, hops.length > 0 ? { hops, passed: node } : { station: name })}
    />
  )
}

function Station({
  viewer,
  station: { node, kind, addsRoute },
  name,
  highlighted,
  position,
  hovered,
}: StationProps & { viewer: Viewer }) {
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
