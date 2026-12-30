import { expect, test } from 'vitest'
import { decode } from '../data/decode.ts'
import { networkFile, routesFile } from '../testing/smallNetwork.ts'
import { listRoutes, partInView } from './routeList.ts'

const network = decode(networkFile, routesFile)

/** The network with other names for its routes. */
const named = (names: string[]) => ({
  ...network,
  routes: network.routes.map((route, i) => ({ ...route, name: names[i] })),
})

test('lists each route once, with the ends of all its route spans', () => {
  expect(listRoutes(network, [0, 1, 2])).toEqual([
    {
      route: 1,
      category: 'others',
      name: 'RB2a',
      agency: 'Nordbahn',
      routeSpans: [
        { routeSpan: 1, ends: 'Feld – Hubstadt' },
        { routeSpan: 2, ends: 'Dorf – Kreuz' },
      ],
    },
    {
      route: 2,
      category: 'others',
      name: 'RB2b',
      agency: 'Südbahn',
      routeSpans: [{ routeSpan: 3, ends: 'Gabel – Kreuz' }],
    },
    {
      route: 0,
      category: 'others',
      name: 'RE1',
      agency: 'Fernbahn',
      routeSpans: [{ routeSpan: 0, ends: 'Ost – West' }],
    },
  ])
})

test('lists the categories one after the other', () => {
  const longDistance = {
    ...network,
    routes: network.routes.map((route, i) => ({
      ...route,
      name: ['3', '12', '61', '61'][i],
      type: [101, 101, 102, 102][i],
      agency: i === 3 ? 'SBB' : 'DB Fernverkehr AG',
    })),
  }
  expect(listRoutes(longDistance, [0, 1, 2, 3]).map(({ category, name }) => [category, name])).toEqual([
    ['intercity', '61'],
    ['ice', '3'],
    ['ice', '12'],
    ['others', 'SBB 61'],
  ])
})

test('finds the part of the list in view', () => {
  const at = (scrollTop: number, maxScrollTop = 1000) => partInView({ starts: [0, 400, 1200], scrollTop, maxScrollTop })
  expect(at(0)).toBe(0)
  expect(at(398)).toBe(0)
  expect(at(399.5)).toBe(1)
  expect(at(900)).toBe(1)
  // The last part is too short to get to the top.
  expect(at(999.5)).toBe(2)
  // Everything fits.
  expect(at(0, 0)).toBe(0)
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
