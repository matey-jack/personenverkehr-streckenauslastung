# Pipeline

The TypeScript programs that turn the input data into the files the frontend shows. There are no steps yet.

## Technology

- **TypeScript**, run directly by Node.js.
- **[DuckDB](https://duckdb.org/)** (embedded) for filtering and converting large files. It runs in memory; there is no
  database file.
- **[Parquet](https://parquet.apache.org/)** files for intermediate results.

## Input

The RINF exports from ERA are expected in `data/infrastructure/`, as `export-rinfkg.nq`, `export-ocr.nq` and
`export-eralex.nq`. They are too large for the repository.

The setup and the checks are described in [../readme-development.md](../readme-development.md), "TypeScript".
