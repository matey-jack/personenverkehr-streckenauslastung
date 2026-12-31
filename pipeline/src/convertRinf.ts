// Converts ERA's RINF export to the Parquet files described at `extractRinf`.
import { stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { openDuckDb, sqlPath } from './duckDb.ts'
import { extractRinf } from './extractRinf.ts'

/** The infrastructure that is valid on this day is extracted. */
const DATE = '2027-01-01'

const dir = join(import.meta.dirname, '../data/infrastructure')
const db = await openDuckDb()
try {
  await db.run("SET memory_limit = '6GB'")
  const start = performance.now()
  const files = await extractRinf(db, join(dir, 'export-rinfkg.nq'), dir, DATE)
  for (const file of files) {
    const [[rows]] = (await db.runAndReadAll(`SELECT count(*) FROM ${sqlPath(file)}`)).getRowsJson() as [[string]]
    const kilobytes = Math.ceil((await stat(file)).size / 1000)
    console.log(`${basename(file).padEnd(34)}${rows.padStart(8)} rows${String(kilobytes).padStart(7)} kB`)
  }
  console.log(`${Math.round((performance.now() - start) / 1000)} s`)
} finally {
  db.closeSync()
}
