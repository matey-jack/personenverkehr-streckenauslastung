import { signal } from '@preact/signals'
import { loadNetwork } from './data/load.ts'
import type { RegionalNetwork } from './data/model.ts'

type Loading =
  { status: 'loading' } | { status: 'failed'; message: string } | { status: 'loaded'; network: RegionalNetwork }

export const loading = signal<Loading>({ status: 'loading' })

export async function load() {
  try {
    loading.value = { status: 'loaded', network: await loadNetwork() }
  } catch (error) {
    console.error(error)
    loading.value = { status: 'failed', message: error instanceof Error ? error.message : String(error) }
  }
}
