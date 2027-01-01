import type { DetailsFile, MapFile } from '@streckenauslastung/domain'
import { expect, test } from 'vitest'
import detailsText from '../../public/infrastructure/details.json?raw'
import mapText from '../../public/infrastructure/map.json?raw'
import { POINT_STYLES, SPEED_CLASSES } from '../infrastructure/style.ts'
import { decode } from './decode.ts'

// Checks on the committed data files, to notice when they don't match the frontend. They must hold for any data, so they
// don't check numbers that change with the data set.

const map: MapFile = JSON.parse(mapText)
const details: DetailsFile = JSON.parse(detailsText)

test('can be decoded and is not empty', () => {
  const { points, sections } = decode(map)
  expect(points).not.toHaveLength(0)
  expect(sections).not.toHaveLength(0)
})

test('each line section has details with the same number of tracks', () => {
  expect(Object.keys(details)).toHaveLength(map.lineSections.length)
  expect(map.lineSections.filter(({ id, trackCount }) => details[id]?.tracks.length !== trackCount)).toEqual([])
})

test('the legend covers all types of operational points, speeds and numbers of tracks', () => {
  expect(map.operationalPoints.filter(({ opType }) => !(opType in POINT_STYLES))).toEqual([])
  const { limit } = SPEED_CLASSES[SPEED_CLASSES.length - 1]
  expect(map.lineSections.filter((section) => (section.maximumPermittedSpeed ?? 0) > limit)).toEqual([])
  expect(map.lineSections.filter(({ trackCount }) => trackCount !== 1 && trackCount !== 2)).toEqual([])
})
