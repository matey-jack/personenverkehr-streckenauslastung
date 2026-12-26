import { expect, test } from 'vitest'
import { decode } from '../data/decode.ts'
import { networkFile, servicesFile } from '../testing/smallNetwork.ts'
import { searchHubs } from './searchHubs.ts'

const small = decode(networkFile, servicesFile)
const names = ['Frankfurt (Main) Hbf', 'München Hbf', 'Frankfurt (Oder)', 'Fürth (Bay) Hbf']
const network = {
  ...small,
  nodes: names.map((name) => ({ ...small.nodes[0], name })),
  hubs: names.map((_, node) => ({ node, rank: 10 - node })),
}
const search = (query: string, limit = 10) => searchHubs(network, query, limit).map((hub) => names[hub.node])

test('finds parts of names, by descending rank', () => {
  expect(search('frankfurt')).toEqual(['Frankfurt (Main) Hbf', 'Frankfurt (Oder)'])
  expect(search('oder')).toEqual(['Frankfurt (Oder)'])
  expect(search('xyz')).toEqual([])
})

test('needs all words, in any order', () => {
  expect(search(' hbf  frankfurt ')).toEqual(['Frankfurt (Main) Hbf'])
})

test('ignores accents, however they are encoded', () => {
  expect(search('munchen')).toEqual(['München Hbf'])
  expect(search('FÜRTH')).toEqual(['Fürth (Bay) Hbf'])
  expect(search('fu\u0308rth')).toEqual(['Fürth (Bay) Hbf'])
})

test('returns the first ones up to the limit, and any for an empty query', () => {
  expect(search('', 2)).toEqual(['Frankfurt (Main) Hbf', 'München Hbf'])
})
