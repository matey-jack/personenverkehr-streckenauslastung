/**
 * The two data files as they are parsed from JSON, without the parts that the frontend doesn't use. In both:
 *
 * - `version` is raised with every change that readers have to adapt to.
 * - Tables are objects of columns of equal length; other tables refer to a row by its index.
 * - A path or coverage is a flat list of runs along lines: `line, from, to, line, from, to, …`, with `from` and `to` the
 *   positions of nodes on the line; `from > to` runs against the direction in which the line is listed.
 */

/**
 * `network.json`.
 *
 * - `nodes`: the GTFS station ID, name, latitude and longitude in units of 10⁻⁵ degrees (null where the data has none),
 *   sorted by name, then ID.
 * - `lines`: the nodes of each line in order, from an end to an end; a ring repeats its first node at the end. For each
 *   section, from one node to the next, `medianSecs` is the median travel time of the trips and `tripDays` their trip
 *   days.
 */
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

/**
 * `routes.json`.
 *
 * - `network`: the version of the network file it refers to.
 * - `routes`: the GTFS route ID, name (with the suffix that tells the route apart from its variants), route type and
 *   agency name of each route, sorted by route type, short name, suffix, then ID. Its `coverage` is its regular coverage:
 *   the line sections that its trips use on the same weekday in at least 5 weeks, as runs with `from < to`, sorted by line
 *   and position.
 * - `mainRouteSpans`: the index of the route, the trip days, the typical stop sequence as nodes (null for a station that is
 *   no node) and the path (null if there is none).
 * - `hubs`: the hub stations in their order, with their rank.
 */
export interface RoutesFile {
  format: string
  version: number
  network: { version: number }
  routes: {
    id: string[]
    name: string[]
    type: number[]
    agency: (string | null)[]
    coverage: number[][]
  }
  mainRouteSpans: {
    route: number[]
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
const ROUTES_FORMAT = 'streckenauslastung-routes'
const ROUTES_VERSION = 5

/** Returns the parsed JSON of `network.json` if it has the format and version that the frontend can read, else throws. */
export function checkNetworkFile(json: unknown): NetworkFile {
  checkHeader('network.json', json, NETWORK_FORMAT, NETWORK_VERSION)
  return json as NetworkFile
}

/** Like `checkNetworkFile` for `routes.json`, which also has to refer to the same version of the network file. */
export function checkRoutesFile(json: unknown): RoutesFile {
  checkHeader('routes.json', json, ROUTES_FORMAT, ROUTES_VERSION)
  const file = json as RoutesFile
  if (file.network?.version !== NETWORK_VERSION) {
    throw new Error(
      `routes.json refers to version ${file.network?.version} of network.json, but this page needs version ${NETWORK_VERSION}.`,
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
