import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { openDuckDb, sqlPath } from './duckDb.ts'

test('writes a Parquet file and reads it back, also with a quote in the path', async () => {
  const dir = await mkdtemp(join(tmpdir(), "duck'db-"))
  const db = await openDuckDb()
  try {
    const file = sqlPath(join(dir, 'names.parquet'))
    await db.run(`COPY (SELECT 1 AS id, 'Köln Hbf' AS name) TO ${file} (FORMAT parquet)`)
    const rows = await db.runAndReadAll(`SELECT * FROM ${file}`)
    expect(rows.getRowObjectsJS()).toEqual([{ id: 1, name: 'Köln Hbf' }])
  } finally {
    db.closeSync()
    await rm(dir, { recursive: true })
  }
})
