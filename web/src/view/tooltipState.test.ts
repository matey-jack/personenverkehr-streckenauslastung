import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { LEAVE_DELAY, TooltipState } from './tooltipState.ts'

const A = { bundle: 0 }
const B = { bundle: 1 }
const STATION = { point: 0 }
const mouse = { x: 1, y: 1 }
const later = { x: 2, y: 2 }

let tooltip: TooltipState
const place = () => tooltip.shown.value?.place ?? null

beforeEach(() => {
  vi.useFakeTimers()
  tooltip = new TooltipState()
})
afterEach(() => vi.useRealTimers())

test('stays for a while after the mouse has left, however it moves', () => {
  tooltip.hover(A, mouse)
  vi.advanceTimersByTime(10 * LEAVE_DELAY)
  expect(place()).toEqual(A)
  tooltip.leave()
  vi.advanceTimersByTime(LEAVE_DELAY - 1)
  tooltip.leave()
  expect(place()).toEqual(A)
  vi.advanceTimersByTime(1)
  expect(place()).toBeNull()
})

test('does not follow the mouse within a place, but moves to another one at once', () => {
  tooltip.hover(A, mouse)
  tooltip.hover({ ...A }, later)
  expect(tooltip.shown.value?.mouse).toEqual(mouse)
  tooltip.leave()
  tooltip.hover(B, later)
  expect(tooltip.shown.value).toEqual({ place: B, mouse: later })
  tooltip.hover(STATION, later)
  expect(place()).toEqual(STATION)
  vi.advanceTimersByTime(10 * LEAVE_DELAY)
  expect(place()).toEqual(STATION)
})
