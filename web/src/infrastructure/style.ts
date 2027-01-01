import type { LineSection } from '@streckenauslastung/domain'

/** The upper limits of the maximum speed in km/h, ascending, and their colors. Faster ones are in the last class. */
// The colors get darker with the speed. Neighbors are distinct also with color blindness.
export const SPEED_CLASSES = [
  { limit: 60, color: '#edb417' },
  { limit: 100, color: '#f7791a' },
  { limit: 120, color: '#e84461' },
  { limit: 160, color: '#b73095' },
  { limit: 200, color: '#573bc3' },
  { limit: 250, color: '#01388d' },
  { limit: 300, color: '#04203a' },
]

export const UNKNOWN_SPEED_COLOR = '#00b3a4'

/** In pixels, like all measures here. */
export const SINGLE_TRACK_WIDTH = 1.5
export const DOUBLE_TRACK_WIDTH = 3.5

export const DASH = [4, 4]

/** Between the middles of parallel line sections. */
export const LANE_DISTANCE = 5

/** How a line section is drawn. */
export interface LineStyle {
  color: string
  width: number
  dashed: boolean
}

export function speedColor(speed: number | null): string {
  if (speed === null) return UNKNOWN_SPEED_COLOR
  return (SPEED_CLASSES.find(({ limit }) => speed <= limit) ?? SPEED_CLASSES[SPEED_CLASSES.length - 1]).color
}

export function lineStyle(section: LineSection): LineStyle {
  return {
    color: speedColor(section.maximumPermittedSpeed),
    width: section.trackCount > 1 ? DOUBLE_TRACK_WIDTH : SINGLE_TRACK_WIDTH,
    dashed: section.contactLineSystemType === 'Not electrified',
  }
}

/** From this scale on, in pixels per kilometre, switches are shown. */
export const SWITCH_ZOOM = 6

export type Shape = 'ring' | 'dot' | 'diamond' | 'square' | 'triangle'

/** The types of operational points by descending importance, with the size relative to that of a station. */
export const POINT_STYLES: Record<string, { shape: Shape; size: number }> = {
  station: { shape: 'ring', size: 1 },
  'passenger stop': { shape: 'dot', size: 0.7 },
  junction: { shape: 'diamond', size: 1.1 },
  'border point': { shape: 'square', size: 1 },
  'technical change': { shape: 'triangle', size: 1.1 },
  switch: { shape: 'dot', size: 0.4 },
}

/** Types that are not in the list are drawn too. */
export const pointStyle = (opType: string) => POINT_STYLES[opType] ?? { shape: 'square', size: 1 }

/** Of a station. Small while the map shows so much that the operational points would hide the lines. */
export const pointRadius = (scale: number) => Math.min(Math.max(scale * 0.4, 0.75), 5)

export const isPointShown = (opType: string, scale: number) => opType !== 'switch' || scale >= SWITCH_ZOOM
