// Converts the extracted infrastructure to the files that the frontend loads, see `writeFrontendFiles`.
import { stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { openDuckDb } from './duckDb.ts'
import { writeFrontendFiles } from './writeFrontendFiles.ts'

const db = await openDuckDb()
try {
  const files = await writeFrontendFiles(
    db,
    join(import.meta.dirname, '../data/infrastructure'),
    join(import.meta.dirname, '../../web/public/infrastructure'),
  )
  for (const file of files) console.log(`${basename(file).padEnd(14)}${Math.ceil((await stat(file)).size / 1000)} kB`)
} finally {
  db.closeSync()
}
