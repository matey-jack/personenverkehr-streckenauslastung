import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DuckDBConnection } from '@duckdb/node-api'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { openDuckDb, sqlPath } from './duckDb.ts'
import { fillElectrificationGaps } from './fillElectrificationGaps.ts'

let dir: string
let db: DuckDBConnection

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'electrification-'))
  db = await openDuckDb()
  await db.run(`
    COPY (
      SELECT * FROM (VALUES
        ('a', 'gap', NULL, 250), ('b', 'gap', NULL, 250), ('c', 'other gap', NULL, 40),
        ('d', 'known', 'Third Rail', 100), ('e', 'partly known', 'Not electrified', 50), ('f', 'partly known', NULL, 50)
      ) AS t (id, sectionOfLine, contactLineSystemType, maximumPermittedSpeed)
    ) TO ${sqlPath(join(dir, 'tracks.parquet'))} (FORMAT parquet)`)
})
afterEach(async () => {
  db.closeSync()
  await rm(dir, { recursive: true })
})

const fill = async (...entries: [sectionOfLine: string, contactLineSystemType: string | null][]) => {
  const gaps = entries.map(([sectionOfLine, contactLineSystemType]) => ({
    sectionOfLine,
    contactLineSystemType,
    note: 'A note',
    sources: ['A source'],
  }))
  await writeFile(join(dir, 'gaps.json'), JSON.stringify(gaps))
  await fillElectrificationGaps(db, join(dir, 'tracks.parquet'), join(dir, 'gaps.json'))
  return (await db.runAndReadAll('SELECT * FROM filledSectionTracks ORDER BY id')).getRowsJson()
}

const unchanged = [
  ['c', 'other gap', null, 40],
  ['d', 'known', 'Third Rail', 100],
  ['e', 'partly known', 'Not electrified', 50],
  ['f', 'partly known', null, 50],
]

test('fills the electrification of all tracks of a line section and changes nothing else', async () => {
  expect(await fill(['gap', 'Not electrified'])).toEqual([
    ['a', 'gap', 'Not electrified', 250],
    ['b', 'gap', 'Not electrified', 250],
    ...unchanged,
  ])
})

test('changes nothing without entries', async () => {
  expect(await fill()).toEqual([['a', 'gap', null, 250], ['b', 'gap', null, 250], ...unchanged])
})

test.each([
  ['known', 'Third Rail', 'known: has a value in RINF'],
  ['partly known', 'Not electrified', 'partly known: has a value in RINF'],
  ['missing', 'Third Rail', 'missing: has no tracks in RINF'],
  ['gap', 'Overhead line', 'gap: the value is not one that RINF uses'],
  ['gap', null, 'gap: the value is not one that RINF uses'],
])('fails for the line section "%s" with the value %s', async (section, value, message) => {
  await expect(fill(['other gap', 'Third Rail'], [section, value])).rejects.toThrow(message)
})

test('fails if a line section has several entries', async () => {
  await expect(fill(['gap', 'Third Rail'], ['gap', 'Third Rail'])).rejects.toThrow('gap: has several entries')
})
