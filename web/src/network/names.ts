import type { Route } from '../data/model.ts'

/** The natural order of the names of routes and stations, so RE3 before RE16. */
export const compareNames = new Intl.Collator('de', { numeric: true }).compare

/** What DB Fernverkehr calls its trains, by route type. */
const DB_TRAIN_NAMES = new Map([
  [101, 'ICE'],
  [102, 'IC'],
])

/** The name to show for a route. Most routes of DB Fernverkehr are named only by a number, with the suffix of a variant. */
export function displayName({ name, type, agency }: Pick<Route, 'name' | 'type' | 'agency'>) {
  const trainName = DB_TRAIN_NAMES.get(type)
  return trainName && agency === 'DB Fernverkehr AG' && /^\d+[a-z]*$/.test(name) ? `${trainName} ${name}` : name
}
