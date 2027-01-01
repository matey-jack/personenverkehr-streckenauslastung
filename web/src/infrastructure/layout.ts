import type { Infrastructure, MapSection } from '../data/model.ts'
import { apply, type Size, type Transform } from '../geo/fit.ts'
import type { Point } from '../geo/project.ts'
import { LANE_DISTANCE, type LineStyle, lineStyle } from './style.ts'

/** Line sections that are drawn in one go: each one starts where the one before ends. */
export type Chain = MapSection[]

/**
 * The line sections grouped by their style, and within that, in chains. When all of Germany is shown, most line sections are
 * shorter than a dash. So the dashes have to go on from one to the next.
 */
export function chainsByStyle({ sections }: Infrastructure): { style: LineStyle; chains: Chain[] }[] {
  const groups = new Map<string, { style: LineStyle; chains: Chain[] }>()
  for (const section of sections) {
    const style = lineStyle(section)
    const key = JSON.stringify(style)
    const group = groups.get(key) ?? { style, chains: [] }
    groups.set(key, group)
    const last = group.chains.at(-1)
    const previous = last?.at(-1)
    if (previous?.lineId === section.lineId && previous.end === section.start) last?.push(section)
    else group.chains.push([section])
  }
  return [...groups.values()]
}

/** Both ends of a line section in pixels, moved sideways if there are parallel ones. */
export function segmentOf({ points }: Infrastructure, section: MapSection, transform: Transform): [Point, Point] {
  const start = apply(transform, points[section.start].position)
  const end = apply(transform, points[section.end].position)
  const length = Math.hypot(end.x - start.x, end.y - start.y)
  if (section.lane === 0 || length === 0) return [start, end]
  // Parallel line sections can have opposite directions, but must be moved relative to the same one.
  const distance = (section.lane * LANE_DISTANCE * (section.start < section.end ? 1 : -1)) / length
  const x = -(end.y - start.y) * distance
  const y = (end.x - start.x) * distance
  return [
    { x: start.x + x, y: start.y + y },
    { x: end.x + x, y: end.y + y },
  ]
}

/** Whether a part of the path can be in the area, or less than `margin` outside of it. */
export function isInSight(path: Point[], { width, height }: Size, margin: number): boolean {
  return (
    path.some(({ x }) => x >= -margin) &&
    path.some(({ x }) => x <= width + margin) &&
    path.some(({ y }) => y >= -margin) &&
    path.some(({ y }) => y <= height + margin)
  )
}
