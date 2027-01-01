/** Of an attribute without a value in the data. */
export const MISSING = '–'

export function formatValue(value: string | number | boolean | string[] | null, unit = ''): string {
  if (value === null) return MISSING
  if (typeof value === 'boolean') return value ? 'yes' : 'no'
  if (Array.isArray(value)) return value.join(', ')
  return unit ? `${value} ${unit}` : String(value)
}

export const formatSpeed = (speed: number | null) => (speed === null ? 'speed unknown' : `${speed} km/h`)
export const formatTracks = (count: number) => (count === 1 ? '1 track' : `${count} tracks`)
export const formatElectrification = (type: string | null) => type ?? 'Electrification unknown'

/** See `extractRinf` in `pipeline/src/extractRinf.ts` for the special value. */
export const formatRadius = (radius: number | null) =>
  radius === 99999 ? '99999 (straight)' : formatValue(radius, 'm')

export const formatGradient = ({ km, gradient }: { km: number | null; gradient: number }) =>
  `${gradient} mm/m ${km === null ? 'on the entire track' : `from km ${km}`}`
