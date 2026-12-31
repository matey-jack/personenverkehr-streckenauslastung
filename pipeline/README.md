# Pipeline

The Kotlin programs that turn the published timetable into the data of this project, and the HTML reports to check it.
Everything below refers to this folder; run the commands in it.

This project uses German [GTFS data from Delfi]. Since the dataset is 40 GB large, I did not commit it to the repository. Unpack it into the folder `20261109_fahrplaene_gesamtdeutschland_gtfs` to run the project.

[GTFS data from Delfi]: https://www.opendata-oepnv.de/ht/de/organisation/delfi/startseite?tx_vrrkit_view%5Baction%5D=details&tx_vrrkit_view%5Bcontroller%5D=View&tx_vrrkit_view%5Bdataset_name%5D=deutschlandweite-sollfahrplandaten-gtfs&cHash=af4be4c0a9de59953fb9ee2325ef818f

A condensed and compressed view of the data, however, is part of the repository, so that a lot of the code can be run without the download.

## Technology

- **Kotlin** (on the JVM, Java 25) for all steps: data preparation, the train-physics model, fitting.
- **[DuckDB](https://duckdb.org/)** (embedded, via JDBC) for filtering the GTFS CSV files and for exploration queries. It runs in memory; there is no database file.
- **[Parquet](https://parquet.apache.org/)** files for intermediate results (compressed, columnar, readable by DuckDB, Python/Polars, pandas, …). Small human-facing reports are CSV.
- **[kotlinx.html](https://github.com/Kotlin/kotlinx.html)** for writing HTML reports.
- **Gradle** with the wrapper (`./gradlew`), so no separate Gradle installation is needed. If no JDK 25 is installed, Gradle downloads one automatically.

Why not H2: it is row-oriented and built for transactional workloads, slow at bulk imports and large aggregations, and its file format changes between major versions, which is bad for data files committed to the repository.

## Running

Each pipeline step is a separate Gradle task (`./gradlew tasks --group pipeline` lists them). On Windows use `gradlew.bat` instead of `./gradlew`.

| Task | Input | Output |
|---|---|---|
| `./gradlew filterRail` | `20261109_fahrplaene_gesamtdeutschland_gtfs/*.txt` | `data/rail/*.parquet`: routes with `route_type` 100–199 and their trips, stop_times, stops (incl. parent stations), calendar, calendar_dates, agency |
| `./gradlew tripGroups` | `data/rail/*.parquet` | `data/reports/trip_groups.csv`: for each route, the groups of trips with the same sequence of stations; `data/reports/trip_groups_top.csv`: only the most frequent group of each route |
| `./gradlew routeSpans` | `data/rail/*.parquet` | `data/reports/route_spans.csv`: the main route spans of each route, the primary one first (columns are described in `RouteSpans.kt`) |
| `./gradlew hubStations` | `data/rail/*.parquet` | `data/reports/hub_stations.html`: a page to browse the main route spans by hub station |
| `./gradlew longDistanceStations` | `data/rail/*.parquet` | `data/reports/long-distance_stations.html`: the stations with the most long-distance trip-days, with the numbers of long-distance and regional routes stopping there. `-Ptop=150` sets the number of stations |
| `./gradlew network` | `data/rail/*.parquet`, `data/manual/line-section-decisions.csv`: manual decisions about line sections, and `data/manual/pathing-decisions.csv`: about the paths of trips, both optional (see [../NetworkDerivation.md](../NetworkDerivation.md), "Manual decisions about line sections" and "Manual decisions about pathing") | `data/network/network.json`: the regional rail network, its nodes and lines (the format is described in `Network.kt`); `data/network/routes.json`: the routes on it with their regular coverage, their main route spans with their paths, and the regional hub stations (the format is described in `NetworkRoutes.kt`); and what looks doubtful, in three files (see [../NetworkDerivation.md](../NetworkDerivation.md), "Warnings"): `data/reports/line-section-doubts.csv`: hops for which it is doubtful whether they are line sections, `data/reports/pathing-doubts.csv`: doubtful paths of the trips of a route, `data/reports/network-oddities.csv`: hints at errors in the data. `-Preports`, `-PlineSectionDecisions` and `-PpathingDecisions` set the folder of the reports and the input files. `-Plimits` overrides defaults of `SavingLimits` in `SavingLimits.kt`, for example `-Plimits=minSavingSecs=60,maxLossShare=0.5`; `-PminDates` (dates for the 10-date rule) and `-PpathCandidates` (paths searched per hop) override the defaults in `NetworkStep.kt`. If a regional trip is suspiciously long (see `MAX_REGIONAL_TRIP_KM` in `RegionalNetwork.kt`), an agency with routes of type 100 is not listed in `RouteTypes.kt`, or an input file has mistakes, the step prints errors, writes nothing and fails |
| `./gradlew longDistanceNetwork` | `data/rail/*.parquet`, and the two files of manual decisions in `data/manual/long-distance/`, both optional | The abstract network of the long-distance trains (see [../LongDistanceNetwork.md](../LongDistanceNetwork.md)): the same files as those of `network`, in the folders `data/network/long-distance/` and `data/reports/long-distance/`. It has the same options. If an input file has mistakes, the step prints errors, writes nothing and fails |
| `./gradlew longDistanceSections` | `data/rail/*.parquet` | Trial of the abstract network (see [../LongDistanceNetwork.md](../LongDistanceNetwork.md)), without manual decisions: `data/reports/long-distance_sections.csv`: the abstract line sections and how they fit the regional network; `data/reports/long-distance_hops.csv`: the paths of the other hops; `data/reports/long-distance_new_parallel_sections.csv`: the new parallel sections, with the travel times of the direct trips and of those that stop in between (columns are described in `LongDistanceSections.kt`); stdout: how the hops are narrowed down to line sections, the effect of stricter rules for rare hops, and a comparison with the regional network. `-PbyWeek=false` compares the travel times of all weeks together instead of week by week (see [../NetworkDerivation.md](../NetworkDerivation.md), "Comparing week by week"), `-Pfrom=2026-11-02` and `-Pto` restrict the dates, `-PminDates` sets the 10-date rule, `-Preports` the folder |
| `./gradlew specialRoutes` | `data/rail/*.parquet` | `data/reports/special_routes.csv`: the regional routes, and long-distance ones with a regional `route_type`, that have an unusual short name, with the ends and length of their longest trip (columns are described in `SpecialRoutes.kt`). To be checked with each new timetable for trains that belong in `agenciesNotRegional` or `foreignAgencies` in `RouteTypes.kt` |
| `./gradlew routeCounts` | `data/rail/*.parquet` | stdout: the numbers of routes by short-name prefix (the part before the first digit) and `route_type`, by each of them alone, by prefix, `route_type` and agency, and by agency alone |

Paths can be overridden, e.g. `./gradlew filterRail -Pgtfs=/path/to/gtfs -Pout=data/rail`.

On every push to `main`, GitHub Actions writes the HTML reports and deploys them to GitHub Pages, with the hub stations page as start page (`../.github/workflows/pages.yml`).

`./gradlew test` runs the tests against a tiny hand-made GTFS data set in `src/test/resources/mini_gtfs`.

Static checks, CI and the rules for working on the pipeline are described in [ReadMeDevelopment.md](readme-development.md).

Data conventions in the Parquet files:
- All GTFS columns are kept as text, so IDs keep any leading zeros. Exceptions: `route_type` and `stop_sequence` are integers.
- `stop_times` gets two extra columns `arrival_secs` / `departure_secs`: seconds since midnight of the service day. GTFS times can be 24:00:00 or later for trips running past midnight, so these can exceed 86400.

GitHub rejects files over 100 MB. Check the size of `data/rail/*.parquet` before committing it.
