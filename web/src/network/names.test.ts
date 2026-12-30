import { expect, test } from 'vitest'
import { displayName } from './names.ts'

const DB = 'DB Fernverkehr AG'

test('completes the numbers of DB Fernverkehr by the route type', () => {
  expect(displayName({ name: '42', type: 101, agency: DB })).toBe('ICE 42')
  expect(displayName({ name: '35a', type: 102, agency: DB })).toBe('IC 35a')
})

test('leaves all other names as they are', () => {
  expect(displayName({ name: '12N-3', type: 102, agency: DB })).toBe('12N-3')
  expect(displayName({ name: 'ECM-3', type: 102, agency: DB })).toBe('ECM-3')
  expect(displayName({ name: '61', type: 102, agency: 'SBB' })).toBe('61')
  expect(displayName({ name: '1a', type: 106, agency: DB })).toBe('1a')
  expect(displayName({ name: '3', type: 101, agency: null })).toBe('3')
})
