import type { Infrastructure } from '../data/model.ts'
import { POINT_STYLES } from './style.ts'

/** An operational point by its index, or a line by its number. */
export type Found = { point: number } | { line: string }

export type Search = (query: string, limit: number) => Found[]

const TYPES = Object.keys(POINT_STYLES)

/**
 * Prepares the search for lines whose number starts with the query, and for operational points whose names contain all
 * words of the query, ignoring case and accents. Lines come first, then names that start with the query, then the
 * others. Among those, the more important types come first.
 */
export function createSearch({ points, lines }: Infrastructure): Search {
  const lineIds = [...lines.keys()].sort()
  const entries = points
    .map(({ opName, opType }, point) => ({ point, name: normalize(opName), type: TYPES.indexOf(opType) }))
    .sort((a, b) => a.type - b.type || (a.name < b.name ? -1 : Number(a.name > b.name)))
  return (query, limit) => {
    const text = normalize(query).trim()
    if (text === '') return []
    const words = text.split(/\s+/)
    const matches = entries.filter(({ name }) => words.every((word) => name.includes(word)))
    const [first, others] = [true, false].map((starts) =>
      matches.filter(({ name }) => name.startsWith(text) === starts).map(({ point }) => ({ point })),
    )
    return [...lineIds.filter((line) => line.startsWith(text)).map((line) => ({ line })), ...first, ...others].slice(
      0,
      limit,
    )
  }
}

/** Splits the accents from their letters and removes them, so that "Munchen" finds "München". */
function normalize(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}
