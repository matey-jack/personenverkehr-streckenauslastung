import type { Network, Run } from '../data/model.ts'
import type { Point } from '../geo/project.ts'
import type { Highlight, PathSection } from './highlight.ts'

/** A piece of a line that is drawn as one element, with the sections it stands for. */
export interface Piece {
  sections: Run
  /** The ends of the piece, in kilometres. */
  start: Point
  end: Point
}

/** One piece per line section. */
export function layOutPieces({ nodes, lines }: Network, ranges: Run[]): Piece[] {
  return ranges.flatMap(({ line, from, to }) => {
    const points = lines[line].nodes.slice(from, to + 1).map((node) => nodes[node].position)
    return points.slice(1).map((end, i) => ({
      sections: { line, from: from + i, to: from + i + 1 },
      start: points[i],
      end,
    }))
  })
}

/** What to draw of a highlight behind another one: the paths without their colors, or if there are none, the coverage. */
export function layOutBand(network: Network, { paths, coverage }: Highlight): Piece[] {
  return layOutPieces(network, paths.length > 0 ? paths.map(({ line, i }) => ({ line, from: i, to: i + 1 })) : coverage)
}

/** The piece of a line section that stands for one of the route spans using it. */
export interface Lane {
  section: PathSection
  /** One of the `colors` of the section. */
  color: number
  start: Point
  end: Point
}

/**
 * One lane per section and color. The lanes of a section are side by side, centered on it.
 * @param distance between the middles of two lanes, in kilometres
 */
export function layOutLanes({ nodes, lines }: Network, sections: PathSection[], distance: number): Lane[] {
  return sections.flatMap((section) => {
    const { line, i, colors, reversed } = section
    const [a, b] = lines[line].nodes.slice(i, i + 2).map((node) => nodes[node].position)
    const [start, end] = reversed ? [b, a] : [a, b]
    const length = Math.hypot(end.x - start.x, end.y - start.y) || 1 // Two stations can have the same coordinates.
    const across = { x: -(end.y - start.y) / length, y: (end.x - start.x) / length }
    return colors.map((color, lane) => {
      const offset = (lane - (colors.length - 1) / 2) * distance
      const move = ({ x, y }: Point) => ({ x: x + across.x * offset, y: y + across.y * offset })
      return { section, color, start: move(start), end: move(end) }
    })
  })
}
