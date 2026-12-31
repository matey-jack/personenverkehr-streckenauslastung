// Runs an SQL file on lab.db and prints the result of each query: node runSql.mjs sql/stopCost.sql
// Or a single query: node runSql.mjs "select * from trips limit 3"
import { readFileSync } from 'node:fs'
import { openLab, printTable } from './data.mjs'

const [source] = process.argv.slice(2)
if (!source) throw new Error('usage: node runSql.mjs <file.sql or query>')
const lab = await openLab()
const sql = source.endsWith('.sql') ? readFileSync(source, 'utf8') : source
for (const statement of sql.replace(/--.*/g, '').split(';')) {
  if (!statement.trim()) continue
  const rows = await lab(statement)
  if (/^\s*(create|insert)\b/i.test(statement)) continue
  printTable(rows)
  console.log()
}
