import { expect, test } from 'vitest'
import { categoryOf, displayName, nameInCategory } from './names.ts'

const DB = 'DB Fernverkehr AG'

test('completes the numbers of DB Fernverkehr by the route type', () => {
  expect(displayName({ name: '42', type: 101, agency: DB })).toBe('ICE 42')
  expect(displayName({ name: '35a', type: 102, agency: DB })).toBe('IC 35a')
})

test('leaves all other names as they are', () => {
  expect(displayName({ name: '12N-3', type: 102, agency: DB })).toBe('12N-3')
  expect(displayName({ name: 'ECM-3', type: 102, agency: DB })).toBe('ECM-3')
  expect(displayName({ name: '1a', type: 106, agency: DB })).toBe('1a')
  expect(displayName({ name: '3', type: 101, agency: null })).toBe('3')
  expect(displayName({ name: 'IC-2', type: 102, agency: 'DB Fernverkehr (Codesharing)' })).toBe('IC-2')
  expect(displayName({ name: 'EC-2', type: 102, agency: 'SBB' })).toBe('EC-2')
  expect(displayName({ name: '48', type: 106, agency: 'SBB' })).toBe('48')
})

test('adds the agency to other long-distance routes that look like those of DB Fernverkehr', () => {
  expect(displayName({ name: '61', type: 102, agency: 'SBB' })).toBe('SBB 61')
  expect(displayName({ name: '75b', type: 103, agency: 'THURBO' })).toBe('THURBO 75b')
  expect(displayName({ name: 'ICE', type: 101, agency: 'Österreichische Bundesbahnen' })).toBe('ÖBB ICE')
  expect(displayName({ name: 'IC-1', type: 102, agency: 'PKP Intercity' })).toBe('PKP IC-1')
})

test('leaves out only what the category says', () => {
  const ice = { name: '42', type: 101, agency: DB }
  const intercity = { name: '35a', type: 102, agency: DB }
  const foreign = { name: 'ICE', type: 101, agency: 'SBB' }
  const night = { name: '12N-3', type: 102, agency: DB }
  const routes = [ice, intercity, foreign, night]
  expect(routes.map(categoryOf)).toEqual(['ice', 'intercity', 'others', 'others'])
  expect(routes.map(nameInCategory)).toEqual(['42', '35a', 'SBB ICE', '12N-3'])
})
