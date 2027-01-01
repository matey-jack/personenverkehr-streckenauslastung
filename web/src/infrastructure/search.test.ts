import { expect, test } from 'vitest'
import { decode } from '../data/decode.ts'
import { smallMap } from '../testing/smallMap.ts'
import { createSearch } from './search.ts'

const search = createSearch(decode(smallMap))
const A = { point: 0 }
const B = { point: 1 }
const C = { point: 2 }
const SWITCH = { point: 3 }

test('finds lines by the start of their number', () => {
  expect(search('1', 10)).toEqual([{ line: '1000' }])
  expect(search('2000', 10)).toEqual([{ line: '2000' }])
  expect(search('000', 10)).toEqual([])
})

test('names that start with the query come first, then the more important types', () => {
  expect(search('münster', 10)).toEqual([A, SWITCH, C])
  expect(search('münster', 2)).toEqual([A, SWITCH])
})

test('needs all words, in any order', () => {
  expect(search(' hbf  munster ', 10)).toEqual([A])
})

test('ignores case and accents, however they are encoded', () => {
  expect(search('FURTH', 10)).toEqual([B])
  expect(search('fu\u0308rth', 10)).toEqual([B])
})

test('finds nothing for an empty query', () => {
  expect(search(' ', 10)).toEqual([])
})
