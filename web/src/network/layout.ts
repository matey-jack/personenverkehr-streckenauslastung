import type { RegionalNetwork, Run } from '../data/model.ts'
import type { Point } from '../geo/project.ts'

/** A piece of a line that is drawn as one element, with the sections it stands for. */
export interface Piece {
  sections: Run
  /** The ends of the piece, in kilometres. */
  start: Point
  end: Point
}

/** Segment mode: one piece per line section. */
export function layOutSegments({ nodes, lines }: RegionalNetwork, ranges: Run[]): Piece[] {
  return ranges.flatMap(({ line, from, to }) => {
    const points = lines[line].nodes.slice(from, to + 1).map((node) => nodes[node].position)
    return points.slice(1).map((end, i) => ({
      sections: { line, from: from + i, to: from + i + 1 },
      start: points[i],
      end,
    }))
  })
}
