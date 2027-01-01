import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { DuckDBConnection } from '@duckdb/node-api'
import type {
  DetailsFile,
  LineSection,
  LineSectionDetails,
  MapFile,
  OperationalPoint,
  SectionTrack,
  Tunnel,
} from '@streckenauslastung/domain'
import { sqlPath } from './duckDb.ts'
import { fillElectrificationGaps } from './fillElectrificationGaps.ts'

/**
 * Writes `map.json` and `details.json` to [outDir], see `MapFile` and `DetailsFile`. They are two files because the details
 * are much larger and only needed for a line section that the user selects. [inDir] has the files written by `extractRinf`,
 * and `electrificationGaps.json`, see `fillElectrificationGaps`.
 */
export async function writeFrontendFiles(db: DuckDBConnection, inDir: string, outDir: string): Promise<string[]> {
  const table = (name: string) => sqlPath(join(inDir, `${name}.parquet`))
  const query = async <Row>(sql: string) => (await db.runAndReadAll(sql)).getRowObjectsJson() as Row[]

  await fillElectrificationGaps(db, join(inDir, 'sectionTracks.parquet'), join(inDir, 'electrificationGaps.json'))

  // The map shows one value for all tracks of a line section.
  const differing = await query<{ sectionOfLine: string }>(`
    SELECT sectionOfLine FROM filledSectionTracks GROUP BY sectionOfLine
    HAVING count(DISTINCT coalesce(maximumPermittedSpeed::VARCHAR, '')) > 1
      OR count(DISTINCT coalesce(contactLineSystemType, '')) > 1
    ORDER BY sectionOfLine`)
  if (differing.length > 0) {
    const ids = differing.map((row) => row.sectionOfLine).join(', ')
    throw new Error(`The tracks of these line sections differ in maximum speed or electrification: ${ids}`)
  }

  const map: MapFile = {
    operationalPoints: await query<OperationalPoint>(
      `SELECT id, opName, opType, lat, long FROM ${table('operationalPoints')} ORDER BY id`,
    ),
    lineSections: await query<LineSection>(`
      SELECT s.id, lineId, opStart, opEnd, lengthOfSectionOfLine, count(t.id)::INTEGER AS trackCount,
        any_value(maximumPermittedSpeed) AS maximumPermittedSpeed, any_value(contactLineSystemType) AS contactLineSystemType
      FROM ${table('sectionsOfLine')} s LEFT JOIN filledSectionTracks t ON t.sectionOfLine = s.id
      GROUP BY ALL ORDER BY lineId, any_value(startKm), s.id`),
  }

  const tunnels = Map.groupBy(
    await query<Tunnel & { sectionTrack: string }>(`SELECT * FROM ${table('tunnels')} ORDER BY startKm, id`),
    (tunnel) => tunnel.sectionTrack,
  )
  const tracks = Map.groupBy(
    await query<Omit<SectionTrack, 'tunnels'> & { sectionOfLine: string }>(
      `SELECT * FROM filledSectionTracks ORDER BY id`,
    ),
    (track) => track.sectionOfLine,
  )
  const sections = await query<Omit<LineSectionDetails, 'tracks'> & { id: string }>(
    `SELECT id, solNature, startKm, endKm FROM ${table('sectionsOfLine')} ORDER BY id`,
  )
  const details: DetailsFile = Object.fromEntries(
    sections.map(({ id, ...section }) => [
      id,
      {
        ...section,
        tracks: (tracks.get(id) ?? []).map(({ sectionOfLine: _, ...track }) => ({
          ...track,
          tunnels: (tunnels.get(track.id) ?? []).map(({ sectionTrack: _, ...tunnel }) => tunnel),
        })),
      },
    ]),
  )

  await mkdir(outDir, { recursive: true })
  const files = { 'map.json': map, 'details.json': details }
  for (const [name, content] of Object.entries(files)) await writeFile(join(outDir, name), JSON.stringify(content))
  return Object.keys(files).map((name) => join(outDir, name))
}
