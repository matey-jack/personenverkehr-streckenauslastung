// Access to the data of the pipeline and to lab.db, shared by the experiments.

import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { DuckDBInstance } from '@duckdb/node-api'

/** The absolute path of [file], which is relative to the root of the repository. */
export const path = (file) => fileURLToPath(new URL(`../${file}`, import.meta.url))

export const LAB = path('experiments/lab.db')

/** All strings in the declaration of the list or map [name] in a Kotlin [file], so that we don't need a copy of it. */
export function kotlinStrings(file, name) {
  const source = readFileSync(path(`pipeline/src/main/kotlin/streckenauslastung/${file}`), 'utf8')
  const code = source.replace(/ *\/\/.*/g, '')
  const declaration = code.match(new RegExp(`val ${name} = [^]*?(?:\\n\\)|\\(.*\\)\\n)`))?.[0]
  const strings = [...(declaration ?? '').matchAll(/"([^"]+)"/g)].map((match) => match[1])
  if (!strings.length) throw new Error(`no strings found for ${name} in ${file}`)
  return strings
}

/** Opens lab.db for reading. Returns a function that runs an SQL query and returns its rows as objects. */
export async function openLab() {
  if (!existsSync(LAB)) throw new Error('lab.db is missing, run: node prepareData.mjs')
  const instance = await DuckDBInstance.create(LAB, { access_mode: 'READ_ONLY' })
  const connection = await instance.connect()
  return async (sql) => (await connection.runAndReadAll(sql)).getRowObjectsJson()
}

/** The distance as the crow flies in km between two points with lat and lon in degrees. */
export function km(p, q) {
  const rad = Math.PI / 180
  const x = (q.lon - p.lon) * rad * Math.cos(((p.lat + q.lat) / 2) * rad)
  const y = (q.lat - p.lat) * rad
  return 6371 * Math.hypot(x, y)
}

/** The regional network as the pipeline wrote it: its nodes with id, name, lat and lon, and its lines. */
export function regionalNetwork() {
  const { nodes, lines } = JSON.parse(readFileSync(path('pipeline/data/network/network.json')))
  return {
    nodes: nodes.id.map((id, i) => ({ id, name: nodes.name[i], lat: nodes.lat[i] / 1e5, lon: nodes.lon[i] / 1e5 })),
    lines: lines.nodes.map((line, i) => ({ nodes: line, medianSecs: lines.medianSecs[i] })),
  }
}

/** Prints [rows], which are objects with the same keys, as a table. */
export function printTable(rows) {
  if (!rows.length) return console.log('(nothing)')
  const text = (value) => (value !== null && typeof value === 'object' ? JSON.stringify(value) : String(value))
  const table = [Object.keys(rows[0]), ...rows.map((row) => Object.values(row).map(text))]
  const widths = table[0].map((_, i) => Math.max(...table.map((row) => row[i].length)))
  for (const row of table)
    console.log(
      row
        .map((cell, i) => cell.padEnd(widths[i]))
        .join('  ')
        .trimEnd(),
    )
}
