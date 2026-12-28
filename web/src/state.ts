import { computed, signal } from '@preact/signals'
import { loadNetwork } from './data/load.ts'
import type { RegionalNetwork } from './data/model.ts'
import type { Zoom } from './geo/zoom.ts'
import { highlightRoute } from './network/highlight.ts'
import { listRoutes } from './network/routeList.ts'
import { selectNetwork } from './network/select.ts'

type Loading =
  { status: 'loading' } | { status: 'failed'; message: string } | { status: 'loaded'; network: RegionalNetwork }

export const loading = signal<Loading>({ status: 'loading' })

/** The nodes of the selected hub stations, in the order in which they were selected. */
export const selectedHubs = signal<number[]>([])

/** What is shown of the network; null as long as no hub station is selected. */
export const shown = computed(() =>
  loading.value.status === 'loaded' && selectedHubs.value.length > 0
    ? selectNetwork(loading.value.network, selectedHubs.value)
    : null,
)

/** The routes of the shown route spans, in the order of the list. */
export const shownRoutes = computed(() =>
  loading.value.status === 'loaded' && shown.value ? listRoutes(loading.value.network, shown.value.routeSpans) : [],
)

/** Always one of the shown routes, or null. */
export const highlightedRoute = signal<number | null>(null)

export const highlight = computed(() =>
  loading.value.status === 'loaded' && shown.value && highlightedRoute.value !== null
    ? highlightRoute(loading.value.network, highlightedRoute.value, selectedHubs.value, shown.value.ranges)
    : null,
)

/** Null as long as the drawing is fitted, which it is again whenever the selected hub stations change. */
export const zoom = signal<Zoom | null>(null)

export async function load() {
  try {
    loading.value = { status: 'loaded', network: await loadNetwork() }
  } catch (error) {
    console.error(error)
    loading.value = { status: 'failed', message: error instanceof Error ? error.message : String(error) }
  }
}

export function addHub(node: number) {
  if (selectedHubs.value.includes(node)) return
  selectedHubs.value = [...selectedHubs.value, node]
  zoom.value = null
}

export function removeHub(node: number) {
  selectedHubs.value = selectedHubs.value.filter((hub) => hub !== node)
  if (!shownRoutes.value.some(({ route }) => route === highlightedRoute.value)) highlightedRoute.value = null
  zoom.value = null
}

export function clearHubs() {
  selectedHubs.value = []
  zoom.value = null
  highlightedRoute.value = null
}

export function toggleHighlight(route: number) {
  highlightedRoute.value = highlightedRoute.value === route ? null : route
}
