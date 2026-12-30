import { useSignal } from '@preact/signals'
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { Network, NetworkKind } from '../data/model.ts'
import { apply, fitInto, type Size } from '../geo/fit.ts'
import type { Point } from '../geo/project.ts'
import { type Highlight, hopsAt, type SelectedSpan } from '../network/highlight.ts'
import { type Lane, layOutBand, layOutLanes, layOutPieces, type Piece } from '../network/layout.ts'
import type { ShownNetwork, ShownStation, StationKind } from '../network/select.ts'
import type { Viewer } from '../state.ts'
import { showTooltip, stickTooltip, Tooltips } from './Tooltip.tsx'
import { TooltipState } from './tooltipState.ts'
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
  /** Shown less prominently, behind the other one. */
  highlightBehind: Highlight | null
}

export function NetworkGraph(props: GraphProps) {
  const container = useRef<HTMLDivElement>(null)
  const size = useSignal<Size | null>(null)
  const [tooltip] = useState(() => new TooltipState())
  const leaveTooltip = () => tooltip.leave()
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
    // biome-ignore lint/a11y/noStaticElementInteractions: it only makes the tooltip disappear.
    <div class="graph" ref={container} onMouseMove={leaveTooltip} onMouseLeave={leaveTooltip}>
      {size.value && <Drawing {...props} size={size.value} tooltip={tooltip} />}
    </div>
  )
}

interface DrawingProps extends GraphProps {
  size: Size
  tooltip: TooltipState
}

function Drawing({ viewer, network, shown, highlight, highlightBehind, size, tooltip }: DrawingProps) {
  const { nodes } = network
  const { kind, zoom } = viewer
  // Not only the nodes and path ends: on a curved line, the stopping stations between them can be far outside of their area.
  const points = shown.stations.map(({ node }) => nodes[node].position)
  const { transform, zoomBy, handlers } = useZoom(zoom, fitInto(points, size, MARGIN), points, size)
  const selected = highlight?.selected
  // The tooltip can still be there for a while. It stays about the route span that was clicked.
  const isHovering = highlight !== viewer.selectedHighlight.value
  // When any of these changes, or the graph disappears, something else is at the place of the tooltip.
  useLayoutEffect(() => () => tooltip.hide(), [tooltip, network, shown, size, zoom.value])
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
    () => <Pieces pieces={layOutPieces(network, shown.ranges)} tooltip={tooltip} />,
    [network, shown, tooltip],
  )
  const band = useMemo(
    () => highlightBehind && <Overlay pieces={layOutBand(network, highlightBehind)} class="band" />,
    [network, highlightBehind],
  )
  const coverage = useMemo(
    () => highlight && <Overlay pieces={layOutPieces(network, highlight.coverage)} class="coverage color-0" />,
    [network, highlight],
  )
  // Their distance is fixed on the screen, so these few do change when zooming.
  const lanes = highlight ? layOutLanes(network, highlight.paths, LANE_DISTANCE / transform.scale) : []
  return (
    <>
      {/* Not a title element, which the browser would show as a second tooltip. */}
      {/* biome-ignore lint/a11y/useSemanticElements: there is no group element in SVG that could have a size. */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: it only hides the tooltip. */}
      <svg
        width={size.width}
        height={size.height}
        class={highlight ? 'dimmed' : undefined}
        role="group"
        aria-label={LABELS[kind]}
        {...handlers}
        onClick={(event) => {
          if (event.target === event.currentTarget) tooltip.hide()
        }}
      >
        <g transform={`translate(${transform.x} ${transform.y}) scale(${transform.scale})`}>
          {lines}
          {band}
          {coverage}
          <Lanes lanes={lanes} />
          {selected && !isHovering && <HoveredHops lanes={lanes} selected={selected} tooltip={tooltip} />}
        </g>
        {/* Below all visible circles, so that they don't cover those of other stations. */}
        {stations
          .filter(({ station }) => kind === 'regional' && (station.kind === 'junction' || station.kind === 'terminal'))
          .map(({ station, position }) => (
            // biome-ignore lint/a11y/noStaticElementInteractions: it only shows more information.
            <circle
              key={station.node}
              class="station-target"
              cx={position.x}
              cy={position.y}
              r={TARGET_RADIUS}
              onMouseMove={showTooltip(tooltip, { node: station.node })}
            />
          ))}
        {stations.map(({ station, name, position }) => {
          const props = {
            station,
            name,
            highlighted: highlight?.stations.has(station.node) ?? false,
            position,
            tooltip,
          }
          return kind === 'regional' ? (
            <Station key={station.node} viewer={viewer} {...props} />
          ) : (
            <LongDistanceStation key={station.node} selected={selected} {...props} />
          )
        })}
      </svg>
      <Tooltips
        viewer={viewer}
        network={network}
        shownRoutes={shown.routes}
        selected={viewer.selectedHighlight.value?.selected}
        tooltip={tooltip}
        transform={transform}
        size={size}
      />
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
  tooltip: TooltipState
}

function Pieces({ pieces, tooltip }: PiecesProps) {
  return (
    <g>
      {pieces.map(({ sections, start, end }) => {
        const ends = { x1: start.x, y1: start.y, x2: end.x, y2: end.y }
        return (
          <g key={`${sections.line}-${sections.from}`}>
            <line class="line" {...ends} />
            {/* biome-ignore lint/a11y/noStaticElementInteractions: it only shows more information. */}
            <line
              class="hover-target"
              {...ends}
              onMouseMove={showTooltip(tooltip, { sections })}
              onClick={stickTooltip(tooltip, { sections })}
            />
          </g>
        )
      })}
    </g>
  )
}

/** Drawn over the lines, but the mouse reaches the targets of the lines through it. */
function Overlay({ pieces, class: className }: { pieces: Piece[]; class: string }) {
  return (
    <g>
      {pieces.map(({ sections, start, end }) => (
        <line
          key={`${sections.line}-${sections.from}`}
          class={className}
          x1={start.x}
          y1={start.y}
          x2={end.x}
          y2={end.y}
        />
      ))}
    </g>
  )
}

/** The paths of the colored route spans. Like the overlays, it lets the mouse through. */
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

interface HoveredHopsProps {
  lanes: Lane[]
  selected: SelectedSpan
  tooltip: TooltipState
}

/** The hops that the tooltip is about, as far as they are shown. It takes the state for the same reason as the tooltips. */
function HoveredHops({ lanes, selected, tooltip }: HoveredHopsProps) {
  const shown = tooltip.shown.value
  if (!shown) return null
  const sections = hopsAt(selected, shown.place).flatMap((hop) => hop.sections)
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
  tooltip: TooltipState
}

/** Drawn the same for all kinds of station. It is filled if the selected route span stops there. */
function LongDistanceStation({
  selected,
  station: { node },
  name,
  highlighted,
  position,
  tooltip,
}: StationProps & { selected: Highlight['selected'] }) {
  const isStop = selected?.stops.has(node) ?? false
  return (
    // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: it only shows more information, and nothing happens on a click.
    <circle
      class={`station${highlighted ? ' on-route' : ''}${isStop ? ' stop' : ''}`}
      cx={position.x}
      cy={position.y}
      r={RADIUS.hub}
      role="img"
      aria-label={name}
      onMouseMove={showTooltip(tooltip, { node })}
    />
  )
}

function Station({
  viewer,
  station: { node, kind, addsRoute },
  name,
  highlighted,
  position,
  tooltip,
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
      onMouseMove={showTooltip(tooltip, { node })}
    />
  )
  if (kind !== 'hub') return circle
  const selected = viewer.selectedHubs.value.includes(node)
  const canToggle = selected || addsRoute
  const toggle = () => {
    if (selected) viewer.removeHub(node)
    else if (addsRoute) viewer.addHub(node)
  }
  return (
    // biome-ignore lint/a11y/useSemanticElements: there is no button element in SVG.
    <g
      class="hub-button"
      role="button"
      tabindex={canToggle ? 0 : undefined} // In SVG, attribute names are case-sensitive.
      aria-label={name}
      aria-pressed={selected}
      aria-disabled={!canToggle}
      onClick={toggle}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault() // The space key would scroll.
        toggle()
      }}
    >
      {circle}
    </g>
  )
}
