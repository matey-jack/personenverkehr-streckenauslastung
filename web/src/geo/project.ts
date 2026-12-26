/** A point on the map in kilometres. As in SVG, y points down, so south. */
export interface Point {
  x: number
  y: number
}

const EARTH_RADIUS_KM = 6371
const radians = (degrees: number) => (degrees * Math.PI) / 180

// The standard parallels are those customary for maps of Germany. The origin is in its middle.
const PARALLEL_1 = radians(48 + 40 / 60)
const PARALLEL_2 = radians(53 + 40 / 60)
const ORIGIN_LAT = radians(51)
const ORIGIN_LON = radians(10.5)

const stretch = (lat: number) => Math.tan(Math.PI / 4 + lat / 2)
const CONE = Math.log(Math.cos(PARALLEL_1) / Math.cos(PARALLEL_2)) / Math.log(stretch(PARALLEL_2) / stretch(PARALLEL_1))
const SCALE = (EARTH_RADIUS_KM * Math.cos(PARALLEL_1) * stretch(PARALLEL_1) ** CONE) / CONE
/** The distance from the tip of the cone. */
const radius = (lat: number) => SCALE / stretch(lat) ** CONE

/**
 * Lambert conformal conic projection of coordinates in degrees. In and around Germany its distances differ from the real
 * ones by well below 1 %, so that distances as the crow flies can be computed from the projected points.
 */
export function project(lat: number, lon: number): Point {
  const r = radius(radians(lat))
  const angle = CONE * (radians(lon) - ORIGIN_LON)
  return { x: r * Math.sin(angle), y: r * Math.cos(angle) - radius(ORIGIN_LAT) }
}
