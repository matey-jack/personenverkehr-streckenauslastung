/**
 * What the pipeline and the frontend share. Both import it from `@streckenauslastung/domain`.
 *
 * The properties have the names and units of the columns described at `extractRinf` in `pipeline/src/extractRinf.ts`.
 */

/** The content of `map.json`: what the frontend needs of every element to draw, describe and find it. */
export interface MapFile {
  operationalPoints: OperationalPoint[]
  lineSections: LineSection[]
}

export interface OperationalPoint {
  id: string
  opName: string
  opType: string
  lat: number
  long: number
}

export interface LineSection {
  id: string
  lineId: string
  /** The `id` of an operational point, like `opEnd`. */
  opStart: string
  opEnd: string
  lengthOfSectionOfLine: number
  trackCount: number
  /** The same for all tracks, like `contactLineSystemType`. */
  maximumPermittedSpeed: number | null
  contactLineSystemType: string | null
}

/** The content of `details.json`: what `map.json` leaves out of the line sections, by their `id`. */
export type DetailsFile = Record<string, LineSectionDetails>

export interface LineSectionDetails {
  solNature: string | null
  startKm: number | null
  endKm: number | null
  tracks: SectionTrack[]
}

export interface SectionTrack {
  id: string
  trackDirection: string | null
  maximumPermittedSpeed: number | null
  minimumHorizontalRadius: number | null
  maximumBrakingDistance: number | null
  contactLineSystemType: string | null
  lineCategory: string[] | null
  protectionLegacySystem: string[] | null
  etcsLevelType: string | null
  gradientProfile: { km: number | null; gradient: number }[] | null
  tunnels: Tunnel[]
}

export interface Tunnel {
  id: string
  tunnelIdentification: string | null
  rollingStockFireCategory: string | null
  lengthOfTunnel: number | null
  crossSectionArea: number | null
  hasEmergencyPlan: boolean | null
  startKm: number | null
  endKm: number | null
}
