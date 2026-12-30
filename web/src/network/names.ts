import type { Route } from '../data/model.ts'

/** The natural order of the names of routes and stations, so RE3 before RE16. */
export const compareNames = new Intl.Collator('de', { numeric: true }).compare

/** The categories of the list of long-distance routes, in its order. */
export const CATEGORIES = ['intercity', 'ice', 'others'] as const

export type Category = (typeof CATEGORIES)[number]

type NamedRoute = Pick<Route, 'name' | 'type' | 'agency'>

/** What DB Fernverkehr calls its trains. */
const DB_TRAIN_NAMES = { intercity: 'IC', ice: 'ICE' }

/** By route type. The regional network has none of these. */
const LONG_DISTANCE_CATEGORIES = new Map<number, Category>([
  [101, 'ice'],
  [102, 'intercity'],
  [103, 'others'],
])

/** Of the agencies with routes whose names look like those of DB Fernverkehr. */
const AGENCY_ACRONYMS = new Map([
  ['Ceske Drahy', 'ČD'],
  ['Dänische Staatsbahnen', 'DSB'],
  ['Nederlandse Spoorwegen', 'NS'],
  ['Österreichische Bundesbahnen', 'ÖBB'],
  ['PKP Intercity', 'PKP'],
  ['SBB', 'SBB'],
  ['SNCF', 'SNCF'],
  ['THURBO', 'THURBO'],
  ['ZSSK', 'ZSSK'],
])

const isNumber = (name: string) => /^\d+[a-z]*$/.test(name)

/** Only the numbered routes of DB Fernverkehr are in the first two categories. */
export function categoryOf({ name, type, agency }: NamedRoute): Category {
  return (agency === 'DB Fernverkehr AG' && isNumber(name) && LONG_DISTANCE_CATEGORIES.get(type)) || 'others'
}

/**
 * The name to show for a route. Most routes of DB Fernverkehr are named only by a number, with the suffix of a variant.
 * Long-distance routes of other agencies that look like these get the acronym of the agency.
 */
export function displayName(route: NamedRoute) {
  const { name, type, agency } = route
  const category = categoryOf(route)
  if (category !== 'others') return `${DB_TRAIN_NAMES[category]} ${name}`
  const looksLikeDb = LONG_DISTANCE_CATEGORIES.has(type) && (isNumber(name) || /^ICE?(-\d+)?$/.test(name))
  const acronym = looksLikeDb && agency !== null && AGENCY_ACRONYMS.get(agency)
  return acronym ? `${acronym} ${name}` : name
}

/** The name to show for a route where its category is shown as well. */
export function nameInCategory(route: NamedRoute) {
  return categoryOf(route) === 'others' ? displayName(route) : route.name
}
