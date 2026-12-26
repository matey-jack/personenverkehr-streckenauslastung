import { decode } from './decode.ts'
import { checkNetworkFile, checkServicesFile } from './files.ts'
import type { RegionalNetwork } from './model.ts'

/** Fetches and decodes both data files. The message of an error it throws can be shown to the user. */
export async function loadNetwork(): Promise<RegionalNetwork> {
  const [network, services] = await Promise.all([fetchJson('network.json'), fetchJson('services.json')])
  return decode(checkNetworkFile(network), checkServicesFile(services))
}

async function fetchJson(name: string): Promise<unknown> {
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
