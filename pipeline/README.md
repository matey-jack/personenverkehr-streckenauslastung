# Pipeline

The TypeScript programs that turn the input data into the files the frontend shows. Run them in the root folder of the
repository:

| Command                                     | What it does                                                                               |
| ------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `node pipeline/src/convertRinf.ts`          | extracts the German infrastructure from the RINF export to `data/infrastructure/*.parquet` |
| `node pipeline/src/exportInfrastructure.ts` | converts these files to those of the frontend, `web/public/infrastructure/*.json`          |

The output files are described at `extractRinf` in [src/extractRinf.ts](src/extractRinf.ts), those of the frontend in
[domain/src/index.ts](../domain/src/index.ts).

## Technology

- **TypeScript**, run directly by Node.js.
- **[DuckDB](https://duckdb.org/)** (embedded) for filtering and converting large files. It runs in memory; there is no
  database file.
- **[Parquet](https://parquet.apache.org/)** files for intermediate results.

## Input

`data/infrastructure/electrificationGaps.json` has the electrification of the few line sections for which RINF has none,
with the sources. `exportInfrastructure.ts` adds it, and not `convertRinf.ts`, so that the Parquet files have only what is
in RINF and a new entry doesn't need the RINF export. The format is described at `fillElectrificationGaps` in
[src/fillElectrificationGaps.ts](src/fillElectrificationGaps.ts).

The RINF exports from ERA are expected in `data/infrastructure/`, as `export-rinfkg.nq`, `export-ocr.nq` and
`export-eralex.nq`. They are too large for the repository. Only `export-rinfkg.nq` is used.

The setup and the checks are described in [../readme-development.md](../readme-development.md), "TypeScript".
