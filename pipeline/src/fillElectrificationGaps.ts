import type { DuckDBConnection } from '@duckdb/node-api'
import { sqlPath } from './duckDb.ts'

/**
 * Creates the temporary table `filledSectionTracks`: the content of [sectionTracksFile], see `extractRinf`, with the
 * electrification from [gapsFile] for the line sections where RINF has none.
 *
 * [gapsFile] is maintained by hand. It is a JSON array with these properties for each line section:
 *
 * - `sectionOfLine`: its `id`
 * - `contactLineSystemType`: the value for all its tracks, one that RINF uses for other tracks
 * - `note`: what to know about the value, for example since when or until when it applies
 * - `sources`: where the value is from
 *
 * Fails if an entry doesn't fill a gap, so that outdated entries get noticed.
 */
export async function fillElectrificationGaps(
  db: DuckDBConnection,
  sectionTracksFile: string,
  gapsFile: string,
): Promise<void> {
  const tracks = sqlPath(sectionTracksFile)
  await db.run(`
    CREATE OR REPLACE TEMP TABLE electrificationGap AS
    SELECT * FROM read_json(${sqlPath(gapsFile)}, format = 'array',
      columns = {sectionOfLine: 'VARCHAR', contactLineSystemType: 'VARCHAR'})`)

  const problems = await db.runAndReadAll(`
    SELECT sectionOfLine || ': ' || problem FROM (
      SELECT sectionOfLine, CASE
        WHEN count(*) OVER (PARTITION BY sectionOfLine) > 1 THEN 'has several entries'
        WHEN sectionOfLine NOT IN (SELECT sectionOfLine FROM ${tracks}) THEN 'has no tracks in RINF'
        WHEN sectionOfLine IN (SELECT sectionOfLine FROM ${tracks} WHERE contactLineSystemType IS NOT NULL)
          THEN 'has a value in RINF'
        WHEN contactLineSystemType IS NULL OR contactLineSystemType NOT IN (
          SELECT contactLineSystemType FROM ${tracks} WHERE contactLineSystemType IS NOT NULL
        ) THEN 'the value is not one that RINF uses'
        END AS problem
      FROM electrificationGap
    ) WHERE problem IS NOT NULL ORDER BY ALL`)
  if (problems.currentRowCount > 0) {
    throw new Error(`Wrong entries in ${gapsFile}:\n${problems.getRows().flat().join('\n')}`)
  }

  await db.run(`
    CREATE OR REPLACE TEMP TABLE filledSectionTracks AS
    SELECT t.* REPLACE (coalesce(t.contactLineSystemType, g.contactLineSystemType) AS contactLineSystemType)
    FROM ${tracks} t LEFT JOIN electrificationGap g USING (sectionOfLine)`)
}
