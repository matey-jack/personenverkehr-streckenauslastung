/** Basel Bad Bf is in Switzerland and has a Swiss ID, but belongs to the German network. */
const EXCEPTIONS = new Set(['ch:1:sloid:90'])

/**
 * Whether the station counts as being in Germany, by its GTFS station ID. Instead of `de:…`, some border points like
 * "Kehl(Gr)" have a UIC station number, padded to 12 digits. It starts with the country code, which is 80 for Germany.
 */
export function isInGermany(stationId: string): boolean {
  return stationId.startsWith('de:') || /^0{5}80\d{5}$/.test(stationId) || EXCEPTIONS.has(stationId)
}
