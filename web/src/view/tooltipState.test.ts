import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { LEAVE_DELAY, STICK_TIME, TooltipState } from './tooltipState.ts'

const A = { sections: { line: 0, from: 0, to: 1 } }
const B = { sections: { line: 0, from: 1, to: 2 } }
const STATION = { node: 0 }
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

test('stays as long as the mouse is over the tooltip', () => {
  tooltip.hover(A, mouse)
  tooltip.leave()
  tooltip.keep()
  vi.advanceTimersByTime(10 * STICK_TIME)
  expect(place()).toEqual(A)
  tooltip.leave()
  vi.advanceTimersByTime(LEAVE_DELAY)
  expect(place()).toBeNull()
})

test('does not follow the mouse within a place, but moves to another one at once', () => {
  tooltip.hover(A, mouse)
  tooltip.hover({ sections: { ...A.sections } }, later)
  expect(tooltip.shown.value?.mouse).toEqual(mouse)
  tooltip.leave()
  tooltip.hover(B, later)
  expect(tooltip.shown.value).toEqual({ place: B, mouse: later })
  tooltip.hover(STATION, later)
  expect(place()).toEqual(STATION)
  vi.advanceTimersByTime(10 * LEAVE_DELAY)
  expect(place()).toEqual(STATION)
})

test('after a click, only another click replaces it for some time', () => {
  tooltip.hover(A, mouse)
  tooltip.stick(A, mouse)
  tooltip.leave()
  tooltip.hover(B, later)
  vi.advanceTimersByTime(STICK_TIME - 1)
  expect(place()).toEqual(A)
  vi.advanceTimersByTime(1)
  expect(place()).toBeNull()

  tooltip.stick(A, mouse)
  tooltip.stick(B, later)
  expect(place()).toEqual(B)
  tooltip.hide()
  expect(place()).toBeNull()
  tooltip.hover(A, mouse)
  expect(place()).toEqual(A)
})

test('stays for the usual time if the mouse leaves at the end of the time after a click', () => {
  tooltip.stick(A, mouse)
  vi.advanceTimersByTime(STICK_TIME - 1)
  tooltip.leave()
  vi.advanceTimersByTime(LEAVE_DELAY - 1)
  expect(place()).toEqual(A)
  vi.advanceTimersByTime(1)
  expect(place()).toBeNull()
})
