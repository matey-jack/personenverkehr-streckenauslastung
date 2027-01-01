import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DuckDBConnection } from '@duckdb/node-api'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { openDuckDb, sqlPath } from './duckDb.ts'
import { writeFrontendFiles } from './writeFrontendFiles.ts'

let dir: string
let db: DuckDBConnection

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'frontend-'))
  db = await openDuckDb()
  await writeTable(
    'operationalPoints',
    `SELECT * REPLACE (lat::DOUBLE AS lat, long::DOUBLE AS long) FROM (VALUES ('DE1', 'Göppingen', 'station', 'DE11', 48.7, 9.6), ('DE2', 'Ulm', 'junction', NULL, 48.4, 9.9))
     AS t (id, opName, opType, primaryLocationCode, lat, long)`,
  )
  await writeTable(
    'sectionsOfLine',
    `SELECT '4700_DE1_DE2' AS id, '4700' AS lineId, 'DE1' AS opStart, 'DE2' AS opEnd, 'Regular SoL' AS solNature,
       1.5::DOUBLE AS lengthOfSectionOfLine, 3.0::DOUBLE AS startKm, 4.5::DOUBLE AS endKm`,
  )
  await writeTracks(160, 160)
  await writeFile(join(dir, 'electrificationGaps.json'), '[]')
  await writeTable(
    'tunnels',
    `SELECT 'tunnel' AS id, 'b' AS sectionTrack, 'Tunnel A' AS tunnelIdentification, NULL::VARCHAR AS rollingStockFireCategory,
       90::DOUBLE AS lengthOfTunnel, NULL::DOUBLE AS crossSectionArea, true AS hasEmergencyPlan,
       3.1::DOUBLE AS startKm, 3.19::DOUBLE AS endKm`,
  )
})
afterEach(async () => {
  db.closeSync()
  await rm(dir, { recursive: true })
})

const writeTable = (name: string, query: string) =>
  db.run(`COPY (${query}) TO ${sqlPath(join(dir, `${name}.parquet`))} (FORMAT parquet)`)

const writeTracks = (speedA: number | null, speedB: number | null) =>
  writeTable(
    'sectionTracks',
    `SELECT id, '4700_DE1_DE2' AS sectionOfLine, direction AS trackDirection, speed::INTEGER AS maximumPermittedSpeed,
       300 AS minimumHorizontalRadius, 1000 AS maximumBrakingDistance, 'Third Rail' AS contactLineSystemType,
       ['F1', 'P3'] AS lineCategory, NULL::VARCHAR[] AS protectionLegacySystem, '2' AS etcsLevelType,
       [{'km': 3.0::DOUBLE, 'gradient': -4.3::DOUBLE}] AS gradientProfile
     FROM (VALUES ('a', 'N', ${speedA ?? 'NULL'}), ('b', 'O', ${speedB ?? 'NULL'})) AS t (id, direction, speed)`,
  )

const read = async (name: string) => JSON.parse(await readFile(join(dir, 'out', name), 'utf8'))

test('writes the map data with one entry for all tracks of a line section', async () => {
  await writeFrontendFiles(db, dir, join(dir, 'out'))
  expect(await read('map.json')).toEqual({
    operationalPoints: [
      { id: 'DE1', opName: 'Göppingen', opType: 'station', lat: 48.7, long: 9.6 },
      { id: 'DE2', opName: 'Ulm', opType: 'junction', lat: 48.4, long: 9.9 },
    ],
    lineSections: [
      {
        id: '4700_DE1_DE2',
        lineId: '4700',
        opStart: 'DE1',
        opEnd: 'DE2',
        lengthOfSectionOfLine: 1.5,
        trackCount: 2,
        maximumPermittedSpeed: 160,
        contactLineSystemType: 'Third Rail',
      },
    ],
  })
})

test('writes the details with the tunnels at their track', async () => {
  await writeFrontendFiles(db, dir, join(dir, 'out'))
  const details = (await read('details.json'))['4700_DE1_DE2']
  expect(details).toMatchObject({ solNature: 'Regular SoL', startKm: 3, endKm: 4.5 })
  const track = {
    maximumPermittedSpeed: 160,
    minimumHorizontalRadius: 300,
    maximumBrakingDistance: 1000,
    contactLineSystemType: 'Third Rail',
    lineCategory: ['F1', 'P3'],
    protectionLegacySystem: null,
    etcsLevelType: '2',
    gradientProfile: [{ km: 3, gradient: -4.3 }],
  }
  const tunnel = {
    id: 'tunnel',
    tunnelIdentification: 'Tunnel A',
    rollingStockFireCategory: null,
    lengthOfTunnel: 90,
    crossSectionArea: null,
    hasEmergencyPlan: true,
    startKm: 3.1,
    endKm: 3.19,
  }
  expect(details.tracks).toEqual([
    { id: 'a', trackDirection: 'N', ...track, tunnels: [] },
    { id: 'b', trackDirection: 'O', ...track, tunnels: [tunnel] },
  ])
})

test('fails if an electrification gap to fill is none', async () => {
  const gaps = [{ sectionOfLine: '4700_DE1_DE2', contactLineSystemType: 'Third Rail' }]
  await writeFile(join(dir, 'electrificationGaps.json'), JSON.stringify(gaps))
  await expect(writeFrontendFiles(db, dir, join(dir, 'out'))).rejects.toThrow('has a value in RINF')
})

test.each([
  [160, 100],
  [160, null],
])('fails if the tracks of a line section have the speeds %s and %s', async (speedA, speedB) => {
  await writeTracks(speedA, speedB)
  await expect(writeFrontendFiles(db, dir, join(dir, 'out'))).rejects.toThrow('4700_DE1_DE2')
})
