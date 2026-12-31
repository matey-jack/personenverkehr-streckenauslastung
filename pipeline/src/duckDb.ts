import { type DuckDBConnection, DuckDBInstance } from '@duckdb/node-api'

/** Opens an in-memory DuckDB database. All persistent data is in files, not in a database file. */
export async function openDuckDb(): Promise<DuckDBConnection> {
  const instance = await DuckDBInstance.create(':memory:')
  return instance.connect()
}

/** Quotes a path as an SQL string literal. */
export function sqlPath(path: string): string {
  return `'${path.replaceAll("'", "''")}'`
}
