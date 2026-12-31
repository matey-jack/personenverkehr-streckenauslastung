# Pipeline

The TypeScript programs that turn the input data into the files the frontend shows. Run them in the root folder of the
repository:

| Command                            | What it does                                                                              |
| ---------------------------------- | ----------------------------------------------------------------------------------------- |
| `node pipeline/src/convertRinf.ts` | extracts the German infrastructure from the RINF export to `data/infrastructure/*.parquet` |

The output files are described at `extractRinf` in [src/extractRinf.ts](src/extractRinf.ts).

## Technology

- **TypeScript**, run directly by Node.js.
- **[DuckDB](https://duckdb.org/)** (embedded) for filtering and converting large files. It runs in memory; there is no
  database file.
- **[Parquet](https://parquet.apache.org/)** files for intermediate results.

## Input

The RINF exports from ERA are expected in `data/infrastructure/`, as `export-rinfkg.nq`, `export-ocr.nq` and
`export-eralex.nq`. They are too large for the repository. Only `export-rinfkg.nq` is used.

The setup and the checks are described in [../readme-development.md](../readme-development.md), "TypeScript".
