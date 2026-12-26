import { computed, signal } from '@preact/signals'
import { loadNetwork } from './data/load.ts'
import type { RegionalNetwork } from './data/model.ts'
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

export async function load() {
  try {
    loading.value = { status: 'loaded', network: await loadNetwork() }
  } catch (error) {
    console.error(error)
    loading.value = { status: 'failed', message: error instanceof Error ? error.message : String(error) }
  }
}

export function addHub(node: number) {
  if (!selectedHubs.value.includes(node)) selectedHubs.value = [...selectedHubs.value, node]
}

export function removeHub(node: number) {
  selectedHubs.value = selectedHubs.value.filter((hub) => hub !== node)
}

export function clearHubs() {
  selectedHubs.value = []
}
