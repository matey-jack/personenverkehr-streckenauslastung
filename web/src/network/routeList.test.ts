import { expect, test } from 'vitest'
import { decode } from '../data/decode.ts'
import { networkFile, servicesFile } from '../testing/smallNetwork.ts'
import { listRoutes } from './routeList.ts'

const network = decode(networkFile, servicesFile)

test('lists each route once, and tells those with the same short name apart by the ends of all their route spans', () => {
  expect(listRoutes(network, [0, 1, 2, 3])).toEqual([
    { route: 1, shortName: 'RB2', agency: 'Nordbahn', ends: ['Feld – Hubstadt', 'Dorf – Kreuz'] },
    { route: 2, shortName: 'RB2', agency: 'Südbahn', ends: ['Gabel – Kreuz'] },
    { route: 0, shortName: 'RE1', agency: 'Fernbahn', ends: [] },
  ])
})

test('only listed routes count as having the same short name', () => {
  expect(listRoutes(network, [3])).toEqual([{ route: 2, shortName: 'RB2', agency: 'Südbahn', ends: [] }])
})

test('sorts the numbers in the names by value', () => {
  const names = ['RE16', 'S1', 'RE3', 'RB20']
  const routes = network.routes.map((route, i) => ({ ...route, shortName: names[i] }))
  const listed = listRoutes({ ...network, routes }, [0, 1, 2, 3, 4])
  expect(listed.map(({ shortName }) => shortName)).toEqual(['RB20', 'RE3', 'RE16', 'S1'])
})
