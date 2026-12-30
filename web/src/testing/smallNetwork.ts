import type { NetworkFile, RoutesFile } from '../data/files.ts'
import type { Network } from '../data/model.ts'
import { connectedRoutes, selectNetwork } from '../network/select.ts'

/**
 * A small network for the tests, in the format of the data files. Hub stations are marked with *:
 *
 *                              ┌─ Dorf ─┐
 *   West ──── Hubstadt* ── Kreuz        Gabel* ── Feld ──── Ost
 *                              └────────┘
 *
 * - Kreuz and Gabel are junctions connected by two lines.
 * - Hubstadt is a hub station, but only a stopping station. West and Ost are about 210 km away from it.
 */
export const DORF = 0
export const FELD = 1
export const GABEL = 2
export const HUBSTADT = 3
export const KREUZ = 4
export const OST = 5
export const WEST = 6

export const VIA_DORF = 0
export const DIRECT = 1
export const EASTERN = 2
export const WESTERN = 3

export const networkFile: NetworkFile = {
  format: 'streckenauslastung-network',
  version: 1,
  nodes: {
    id: ['de:dorf', 'de:feld', 'de:gabel', 'de:hubstadt', 'de:kreuz', 'de:ost', 'de:west'],
    name: ['Dorf', 'Feld', 'Gabel', 'Hubstadt', 'Kreuz', 'Ost', 'West'],
    lat: [5110000, 5100000, 5100000, 5100000, 5100000, 5100000, 5100000],
    lon: [1035000, 1070000, 1050000, 1000000, 1020000, 1300000, 700000],
  },
  lines: {
    nodes: [
      [GABEL, DORF, KREUZ],
      [GABEL, KREUZ],
      [GABEL, FELD, OST],
      [KREUZ, HUBSTADT, WEST],
    ],
    medianSecs: [[600, 660], [900], [540, 5400], [480, 7200]],
    tripDays: [[700, 1100], [650], [1000, 300], [1000, 300]],
  },
}

export const routesFile: RoutesFile = {
  format: 'streckenauslastung-routes',
  version: 5,
  network: { version: 1 },
  routes: {
    // The two routes RB2 are variants of each other.
    id: ['re1', 'rb2-north', 'rb2-south', 's3'],
    name: ['RE1', 'RB2a', 'RB2b', 'S3'],
    type: [106, 106, 106, 109],
    agency: ['Fernbahn', 'Nordbahn', 'Südbahn', null],
    coverage: [
      [DIRECT, 0, 1, EASTERN, 0, 2, WESTERN, 0, 2],
      // Some trips continue to Ost, beyond the route spans.
      [VIA_DORF, 0, 2, EASTERN, 0, 2, WESTERN, 0, 1],
      [DIRECT, 0, 1],
      [WESTERN, 0, 1],
    ],
  },
  mainRouteSpans: {
    route: [0, 1, 1, 2, 3],
    tripDays: [300, 700, 450, 350, 50],
    stops: [
      // Passes the hub station Gabel without stopping, and reaches far beyond Hubstadt on both sides.
      [OST, HUBSTADT, WEST],
      // Ends within the eastern and the western line.
      [FELD, GABEL, DORF, KREUZ, HUBSTADT],
      [DORF, KREUZ],
      [GABEL, KREUZ],
      // Has no path, and stops at a station that is not in the network.
      [HUBSTADT, null, KREUZ],
    ],
    path: [
      [EASTERN, 2, 0, DIRECT, 0, 1, WESTERN, 0, 2],
      [EASTERN, 1, 0, VIA_DORF, 0, 2, WESTERN, 0, 1],
      [VIA_DORF, 1, 2],
      [DIRECT, 0, 1],
      null,
    ],
  },
  hubs: { node: [HUBSTADT, GABEL], rank: [3, 2] },
}

/** The network with a station moved to this distance east of Hubstadt (west if negative), in kilometres. */
export function withDistance(network: Network, node: number, km: number): Network {
  const { x, y } = network.nodes[HUBSTADT].position
  return { ...network, nodes: network.nodes.with(node, { ...network.nodes[node], position: { x: x + km, y } }) }
}

/** The network with these stations abroad. All others are in Germany. */
export function withAbroad(network: Network, abroad: number[]): Network {
  return { ...network, nodes: network.nodes.map((node, i) => ({ ...node, isInGermany: !abroad.includes(i) })) }
}

/** What the regional viewer shows for the selected hub stations. */
export function selectAround(network: Network, hubs: number[]) {
  return selectNetwork(network, connectedRoutes(network, hubs), hubs)
}
