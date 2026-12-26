# Development of the frontend

Notes on how we work on the TypeScript code, in addition to the project-wide ones in
[../ReadMe-development.md](../ReadMe-development.md). What the pages do is in [spec.md](spec.md), the open work in
[todo.md](todo.md).

## Where the data formats are documented

The frontend reads two files, both written by the `network` step of the pipeline and committed. Their formats are
described only in the KDoc of the classes that write them; the TypeScript types mirror these classes.

| File | Format | What it has |
|---|---|---|
| [network.json](../pipeline/data/network/network.json) | KDoc of `NetworkFile` in [Network.kt](../pipeline/src/main/kotlin/streckenauslastung/Network.kt) | nodes with coordinates, lines with the travel times of their sections |
| [services.json](../pipeline/data/network/services.json) | KDoc of `ServicesFile` in [Services.kt](../pipeline/src/main/kotlin/streckenauslastung/Services.kt) | routes with their coverage, route cores with their paths, regional hub stations |

Where the content comes from:

- Terms (line, junction, route core, …): [../spec.md](../spec.md), "Data Model and Term Definitions".
- Line sections, the 10-date rule, paths and coverage: [../pipeline/spec.md](../pipeline/spec.md), "Derivation from
  regional train data only" and "Finding the path of a trip".
- Hub stations, their rank, and when a route core is "connected" to a station: [../pipeline/spec.md](../pipeline/spec.md),
  "Ideas on meaningfully grouping the Routes (via their route cores)".
- Known oddities: [../pipeline/gtfs_findings.md](../pipeline/gtfs_findings.md), and for the derived network
  [network_warnings.csv](../pipeline/data/reports/network_warnings.csv).

To write the files again, run `./gradlew network` in `pipeline/`.

## Things to watch out for in the data

- A path or coverage is a flat list of numbers, three per run: line, from, to. The numbers are *positions on the line*,
  not node indexes. In a path, `from > to` is normal.
- The coverage of a route is one range per line, from the lowest to the highest position used. A gap within a line is
  not visible in it.
- `path` can be null, and `stops` can contain null. Few route cores are affected, so this is easy to miss when testing.
- A route core can pass a hub station without stopping. "Connected" means stopping there, so use `stops` and not `path`.
- A path can use the same section twice (see "reversal" in the warnings).
- Junctions and terminals are not marked: count the sections at each node over the *whole* network, not over the part
  that is shown.
- Many hub stations are neither a junction nor a terminal.
- Neither names of nodes nor short names of routes are unique. Use the index as the key.
- The suffix of a route core is `a`, `b`, … or, if the short name ends with a letter, `-1`, `-2`, …
- Two lines can connect the same two nodes. Drawn as straight lines, they would lie exactly on top of each other.

## How much data there is

Measured on the files of 2026-12-26, to judge what needs optimizing:

| | |
|---|---|
| Size of `network.json` / `services.json` | 486 / 217 kB, gzipped 153 / 56 kB |
| Nodes | 6538: 750 junctions, 277 terminals, 5511 stopping stations; all have coordinates |
| Lines / line sections | 1420 / 6931 |
| Routes / route cores | 844 / 1115; one route core has no path |
| Regional hub stations | 440, of which 96 are stopping stations |
| Short names shared by several routes | 161; the most frequent, S6, by 16 routes |
| Pairs of nodes connected by two lines | 12; there are no loops |
| Route cores passing a hub station without stopping | 89 |
| Route cores / routes on one section | at most 40 / 43, median 2 / 2 |
| One hub station selected: line sections shown | median 60, at most 442 (München Hbf) |
| One hub station selected: junctions and line ends to label | median 16, at most 95 (Frankfurt (Main) Hbf, Karlsruhe Hbf) |
| One hub station selected: extent of the drawing | median 132 km, at most 751 km (Dresden Hbf) |

So everything can be decoded and indexed on loading, and one SVG element per piece of line is fine.

The large extents come from a few international trains with route type 106 and the short name DRF: those of European
Sleeper (Bruxelles – Milano and Bruxelles – Praha, 42 trip days each) and WESTbahn (München/Stuttgart – Wien). Their
non-stop hops also make very long line sections, up to 507 km (Deventer – Berlin Gesundbrunnen). How the viewer deals with them is
in [spec.md](spec.md), "Overly long routes".

## Setup

- The public folder of Vite is `../pipeline/data/network`: the data files are served in development and copied into the
  build. There can be only one, so there is no `public/` folder here. Other files, like the icon, are in `src/` and
  referred to by their path, so that Vite bundles them.
- The site is deployed to a subfolder, so `base` is `'./'`. Fetch the data files relative to `import.meta.env.BASE_URL`.
- `strict` is the default of the TypeScript version we use, so it is on without being set.
- Files have LF line endings, also on Windows (`.gitattributes`), because Biome checks them.

## Checks

Before committing, run `npm run check` (types, formatting, lint) and `npm test`. `npm run format` fixes most findings of
Biome.

GitHub Actions runs both, and the build, on every push and pull request (`../.github/workflows/tests.yml`). When Claude
Code finishes a turn in which files of `web/` or the two data files changed, a Stop hook
(`../.claude/hooks/web-check.sh`) runs them too, without the build, and has Claude fix any failure.

## Deployment

On every push to `main`, GitHub Actions runs the `network` step of the pipeline, builds the frontend with the data files
just written, and deploys it to GitHub Pages under `app/`, beside the HTML reports of the pipeline
(`../.github/workflows/pages.yml`).
