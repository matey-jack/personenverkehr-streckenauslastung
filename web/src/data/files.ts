/**
 * The two data files as they are parsed from JSON. The formats are described in the KDoc of `NetworkFile` in
 * Network.kt and `ServicesFile` in Services.kt of the pipeline; these types mirror those classes, without the parts that
 * the frontend doesn't use.
 */

/** `network.json`. */
export interface NetworkFile {
  format: string
  version: number
  nodes: {
    id: string[]
    name: string[]
    lat: (number | null)[]
    lon: (number | null)[]
  }
  lines: {
    nodes: number[][]
    medianSecs: number[][]
    tripDays: number[][]
  }
}

/** `services.json`. */
export interface ServicesFile {
  format: string
  version: number
  network: { version: number }
  routes: {
    id: string[]
    shortName: string[]
    type: number[]
    agency: (string | null)[]
    coverage: number[][]
  }
  mainRouteSpans: {
    route: number[]
    suffix: (string | null)[]
    tripDays: number[]
    stops: (number | null)[][]
    path: (number[] | null)[]
  }
  hubs: {
    node: number[]
    rank: number[]
  }
}

const NETWORK_FORMAT = 'streckenauslastung-network'
const NETWORK_VERSION = 1
const SERVICES_FORMAT = 'streckenauslastung-services'
const SERVICES_VERSION = 3

/** Returns the parsed JSON of `network.json` if it has the format and version that the frontend can read, else throws. */
export function checkNetworkFile(json: unknown): NetworkFile {
  checkHeader('network.json', json, NETWORK_FORMAT, NETWORK_VERSION)
  return json as NetworkFile
}

/** Like `checkNetworkFile` for `services.json`, which also has to refer to the same version of the network file. */
export function checkServicesFile(json: unknown): ServicesFile {
  checkHeader('services.json', json, SERVICES_FORMAT, SERVICES_VERSION)
  const file = json as ServicesFile
  if (file.network?.version !== NETWORK_VERSION) {
    throw new Error(
      `services.json refers to version ${file.network?.version} of network.json, but this page needs version ${NETWORK_VERSION}.`,
    )
  }
  return file
}

function checkHeader(name: string, json: unknown, format: string, version: number) {
  const header = json as { format?: unknown; version?: unknown } | null
  if (header?.format !== format) throw new Error(`${name} is not a file of the format "${format}".`)
  if (header.version !== version) {
    throw new Error(`${name} has version ${header.version}, but this page needs version ${version}.`)
  }
}
