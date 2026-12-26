import { useSignal } from '@preact/signals'
import { useLayoutEffect, useRef } from 'preact/hooks'
import type { RegionalNetwork } from '../data/model.ts'
import { apply, fitInto, type Size } from '../geo/fit.ts'
import type { Point } from '../geo/project.ts'
import type { Highlight } from '../network/highlight.ts'
import { layOutSegments, type Piece } from '../network/layout.ts'
import type { ShownNetwork, ShownStation, StationKind } from '../network/select.ts'
import { addHub, selectedHubs } from '../state.ts'

/** Around the outermost stations, in pixels. */
const MARGIN = 24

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
    <div class="graph" ref={container}>
      {size.value && <Drawing {...props} size={size.value} />}
    </div>
  )
}

function Drawing({ network, shown, highlight, size }: GraphProps & { size: Size }) {
  const { nodes } = network
  // Not only the nodes and path ends: on a curved line, the stops between them can be far outside of their area.
  const points = shown.stations.map(({ node }) => nodes[node].position)
  const transform = fitInto(points, size, MARGIN)
  const stations = shown.stations.toSorted((a, b) => DRAWING_ORDER.indexOf(a.kind) - DRAWING_ORDER.indexOf(b.kind))
  return (
    <svg width={size.width} height={size.height} class={highlight ? 'dimmed' : undefined}>
      <title>Network of the regional routes stopping at the selected hub stations</title>
      <g transform={`translate(${transform.x} ${transform.y}) scale(${transform.scale})`}>
        {layOutSegments(network, shown.ranges).map((piece) => (
          <PieceOfLine key={`${piece.sections.line}-${piece.sections.from}`} piece={piece} />
        ))}
        {highlight && (
          <>
            <HighlightedPieces class="coverage" pieces={layOutSegments(network, highlight.coverage)} />
            <HighlightedPieces class="path" pieces={layOutSegments(network, highlight.paths)} />
          </>
        )}
      </g>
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
  )
}

const endsOf = ({ start, end }: Piece) => ({ x1: start.x, y1: start.y, x2: end.x, y2: end.y })

/** Drawn over the shown lines, whose hover targets stay reachable. */
function HighlightedPieces({ class: className, pieces }: { class: string; pieces: Piece[] }) {
  return (
    <g class={`highlight ${className}`}>
      {pieces.map((piece) => (
        <line key={`${piece.sections.line}-${piece.sections.from}`} {...endsOf(piece)} />
      ))}
    </g>
  )
}

function PieceOfLine({ piece }: { piece: Piece }) {
  const ends = endsOf(piece)
  return (
    <g>
      <line class="line" {...ends} />
      <line class="hover-target" {...ends} />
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
