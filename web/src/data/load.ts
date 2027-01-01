import type { DetailsFile, MapFile } from '@streckenauslastung/domain'
import { decode } from './decode.ts'
import type { Infrastructure } from './model.ts'

// The messages of the errors thrown here can be shown to the user.

export async function loadInfrastructure(): Promise<Infrastructure> {
  return decode(await fetchJson<MapFile>('infrastructure/map.json'))
}

export function loadDetails(): Promise<DetailsFile> {
  return fetchJson('infrastructure/details.json')
}

async function fetchJson<Content>(name: string): Promise<Content> {
  let response: Response
  try {
    response = await fetch(import.meta.env.BASE_URL + name)
  } catch (cause) {
    throw new Error(`${name} can't be loaded.`, { cause })
  }
  if (!response.ok) throw new Error(`${name} can't be loaded (HTTP status ${response.status}).`)
  try {
    return await response.json()
  } catch (cause) {
    throw new Error(`${name} is incomplete or not JSON.`, { cause })
  }
}
