import type { Hub, RegionalNetwork } from '../data/model.ts'

/** The first hub stations, by rank, whose names contain all words of the query, ignoring case and accents. */
export function searchHubs({ nodes, hubs }: RegionalNetwork, query: string, limit: number): Hub[] {
  const words = normalize(query).split(/\s+/)
  return hubs
    .filter((hub) => {
      const name = normalize(nodes[hub.node].name)
      return words.every((word) => name.includes(word))
    })
    .slice(0, limit)
}

/** Splits the accents from their letters and removes them, so that "Munchen" finds "München". */
function normalize(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}
