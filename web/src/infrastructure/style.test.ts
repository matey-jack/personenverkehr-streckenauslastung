import { expect, test } from 'vitest'
import { smallMap } from '../testing/smallMap.ts'
import {
  DOUBLE_TRACK_WIDTH,
  isPointShown,
  lineStyle,
  SINGLE_TRACK_WIDTH,
  SPEED_CLASSES,
  SWITCH_ZOOM,
  speedColor,
  UNKNOWN_SPEED_COLOR,
} from './style.ts'

test('the limit of a speed class belongs to it', () => {
  expect(speedColor(5)).toBe(SPEED_CLASSES[0].color)
  expect(speedColor(60)).toBe(SPEED_CLASSES[0].color)
  expect(speedColor(61)).toBe(SPEED_CLASSES[1].color)
  expect(speedColor(300)).toBe(SPEED_CLASSES[6].color)
  expect(speedColor(350)).toBe(SPEED_CLASSES[6].color)
  expect(speedColor(null)).toBe(UNKNOWN_SPEED_COLOR)
})

test('the style shows speed, number of tracks and electrification', () => {
  const [electrified, , other] = smallMap.lineSections
  expect(lineStyle(electrified)).toEqual({ color: speedColor(160), width: DOUBLE_TRACK_WIDTH, dashed: false })
  expect(lineStyle(other)).toEqual({ color: UNKNOWN_SPEED_COLOR, width: SINGLE_TRACK_WIDTH, dashed: true })
  expect(lineStyle({ ...electrified, contactLineSystemType: null }).dashed).toBe(false)
})

test('only switches depend on the zoom level', () => {
  expect(isPointShown('switch', SWITCH_ZOOM - 1)).toBe(false)
  expect(isPointShown('switch', SWITCH_ZOOM)).toBe(true)
  expect(isPointShown('border point', 0.1)).toBe(true)
})
