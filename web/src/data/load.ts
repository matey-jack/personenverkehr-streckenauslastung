import { decode } from './decode.ts'
import { checkNetworkFile, checkRoutesFile } from './files.ts'
import type { Network, NetworkKind } from './model.ts'

/** Where the data files of each network are, relative to the page. */
const FOLDERS: Record<NetworkKind, string> = { regional: '', 'long-distance': 'long-distance/' }

/** Fetches and decodes both data files of a network. The message of an error it throws can be shown to the user. */
export async function loadNetwork(kind: NetworkKind): Promise<Network> {
  const folder = FOLDERS[kind]
  const [network, routes] = await Promise.all([fetchJson(`${folder}network.json`), fetchJson(`${folder}routes.json`)])
  return decode(checkNetworkFile(network), checkRoutesFile(routes))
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
