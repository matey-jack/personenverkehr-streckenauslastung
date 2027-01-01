import { expect, test } from 'vitest'
import { formatGradient, formatRadius, formatValue, MISSING } from './format.ts'

test('formats values of all types, also falsy ones', () => {
  expect(formatValue(null, 'm')).toBe(MISSING)
  expect(formatValue(0, 'm')).toBe('0 m')
  expect(formatValue(false)).toBe('no')
  expect(formatValue(['F1', 'P3'])).toBe('F1, P3')
})

test('formats the special values of radius and gradient', () => {
  expect(formatRadius(300)).toBe('300 m')
  expect(formatRadius(99999)).toBe('99999 (straight)')
  expect(formatGradient({ km: 3.1, gradient: -4.3 })).toBe('-4.3 mm/m from km 3.1')
  expect(formatGradient({ km: null, gradient: 0 })).toBe('0 mm/m on the entire track')
})
