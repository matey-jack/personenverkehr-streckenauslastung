import { expect, test } from 'vitest'
import { decode } from '../data/decode.ts'
import { networkFile, servicesFile } from '../testing/smallNetwork.ts'
import { listRoutes } from './routeList.ts'

const network = decode(networkFile, servicesFile)

/** The network with other names for its routes. */
const named = (names: string[]) => ({
  ...network,
  routes: network.routes.map((route, i) => ({ ...route, name: names[i] })),
})

test('lists each route once, with the ends of all its route spans', () => {
  expect(listRoutes(network, [0, 1, 2])).toEqual([
    {
      route: 1,
      name: 'RB2a',
      agency: 'Nordbahn',
      routeSpans: [
        { routeSpan: 1, ends: 'Feld – Hubstadt' },
        { routeSpan: 2, ends: 'Dorf – Kreuz' },
      ],
    },
    { route: 2, name: 'RB2b', agency: 'Südbahn', routeSpans: [{ routeSpan: 3, ends: 'Gabel – Kreuz' }] },
    { route: 0, name: 'RE1', agency: 'Fernbahn', routeSpans: [{ routeSpan: 0, ends: 'Ost – West' }] },
  ])
})

test('sorts the numbers in the names by value', () => {
  const listed = listRoutes(named(['RE16', 'S1', 'RE3', 'RB20']), [0, 1, 2, 3])
  expect(listed.map(({ name }) => name)).toEqual(['RB20', 'RE3', 'RE16', 'S1'])
})

test('sorts routes of the same name, which are in different regions, by their ends', () => {
  const listed = listRoutes(named(['S1', 'S1', 'S1', 'S1']), [0, 1, 2, 3])
  expect(listed.map(({ routeSpans }) => routeSpans[0].ends)).toEqual([
    'Feld – Hubstadt',
    'Gabel – Kreuz',
    'Hubstadt – Kreuz',
    'Ost – West',
  ])
})
