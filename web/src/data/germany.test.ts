import { expect, test } from 'vitest'
import { isInGermany } from './germany.ts'

test.each([
  ['de:05334:1008', 'Aachen Hbf'],
  ['000008000008', 'Kehl(Gr)'],
  ['ch:1:sloid:90', 'Basel Bad Bf'],
])('%s (%s) is in Germany', (id) => {
  expect(isInGermany(id)).toBe(true)
})

test.each([
  ['ch:1:sloid:10', 'Basel SBB'],
  ['ch:1:sloid:9000', 'one that only starts like Basel Bad Bf'],
  ['at:45:50002', 'Salzburg Hbf'],
  ['000008101922', 'Spielfeld(Gr)'],
  ['000005403739', 'Breclav(Gr)'],
  ['pl:unknown:EVANR-5100068', 'Wegliniec'],
])('%s (%s) is abroad', (id) => {
  expect(isInGermany(id)).toBe(false)
})
