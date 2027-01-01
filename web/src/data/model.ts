import type { LineSection, OperationalPoint } from '@streckenauslastung/domain'
import type { Point } from '../geo/project.ts'

/** Operational points and line sections refer to each other by their index in these arrays. */
export interface Infrastructure {
  points: MapPoint[]
  /** Those of a line are next to each other, ordered by their position on the line. */
  sections: MapSection[]
  /** Each line section is in one of these groups of parallel line sections, most of them alone. */
  bundles: number[][]
  /** The line sections of each line, by its number. */
  lines: Map<string, number[]>
  /** The top left and the bottom right corner of the area with all operational points. */
  corners: [Point, Point]
}

export interface MapPoint extends OperationalPoint {
  /** In kilometres, with y pointing south. */
  position: Point
}

export interface MapSection extends LineSection {
  start: number
  end: number
  /** The index of its group in `bundles`. */
  bundle: number
  /** The distance from the middle of the parallel line sections, as a multiple of the distance between two of them. */
  lane: number
}
