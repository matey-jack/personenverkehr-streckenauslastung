# Development of the frontend

Notes on how we work on the TypeScript code, in addition to the project-wide ones in
[../ReadMeDevelopment.md](../readme-development.md). What the pages do is in [Spec.md](Spec.md), the open work in
[Todo.md](Todo.md).

## Design

The steps from the data to the drawing are pure functions, tested without a browser. Only the last one is Preact:

1. **Load and decode** (`src/data/`): fetch both files, check their format and version, and turn them into objects.
   This also projects the coordinates to kilometres (`src/geo/`) and adds what the files leave out, like the number of
   sections at each node.
2. **Select** (`src/network/`): from the shown routes to what is shown of the network, and from the highlighted route to
   what is highlighted of that. In the regional network, the shown routes follow from the selected hub stations,
   in the long-distance network from the choice between Germany and the entire network.
3. **Lay out** (`src/network/layout.ts`): from that to pieces of line with their geometry, still in kilometres.
4. **Draw** (`src/view/`): each line section is drawn once, however many routes use it, with a wide invisible stroke on
   top as the hover target. Only the highlighted route is drawn over it.

Only the lines are scaled by an SVG transform. Stations are placed in pixels, so that they keep their size.

The state shared by the views is in `src/state.ts`, as Preact Signals. Each network has a `Viewer` with a state of its
own, which the views get as a parameter. The state is kept minimal: whatever can be computed from
other state is a `computed`.

The tests don't use the `mini_gtfs` of the pipeline, because it has only one line and no hub station. Instead there are:

- a small network written by hand (`src/testing/smallNetwork.ts`), which has the special cases;
- checks on the committed data files of both networks (`src/data/committedFiles.test.ts`). They also notice when the pipeline changes
  the format without the frontend.

Before designing something new in the user interface, see [../GoodExamples.md](../GoodExamples.md) for what Robert likes.

## Where the data formats are documented

The frontend reads two files, both written by the `network` step of the pipeline and committed. The
`longDistanceNetwork` step writes the same two files for the long-distance trains to the subfolder `long-distance/`.
Their formats are described only in the KDoc of the classes that write them; the TypeScript types mirror these classes.

| File | Format | What it has |
|---|---|---|
| [network.json](../pipeline/data/network/network.json) | KDoc of `NetworkFile` in [Network.kt](../pipeline/src/main/kotlin/streckenauslastung/Network.kt) | nodes with coordinates, lines with the travel times of their sections |
| [routes.json](../pipeline/data/network/routes.json) | KDoc of `RoutesFile` in [NetworkRoutes.kt](../pipeline/src/main/kotlin/streckenauslastung/NetworkRoutes.kt) | routes with their regular coverage, main route spans with their paths, regional hub stations |

Where the content comes from:

- Terms (line, junction, main route span, regular coverage, …): [../domain-model.md](../domain-model.md).
- Line sections, the 10-date rule and paths: [../NetworkDerivation.md](../NetworkDerivation.md), "The regional network"
  and "Finding the path of a trip".
- Hub stations, their rank, and when a main route span is "connected" to a station:
  [../RoutesAndHubs.md](../RoutesAndHubs.md), "Hub stations".
- Known oddities: [../GtfsData.md](../gtfs-data.md), and for the derived network
  the reports in [../pipeline/data/reports/](../pipeline/data/reports/) that are explained in
  [../NetworkDerivation.md](../NetworkDerivation.md), "Warnings".

To write the files again, run `./gradlew network longDistanceNetwork` in `pipeline/`.

## Things to watch out for in the data

- A path or regular coverage is a flat list of numbers, three per run: line, from, to. The numbers are *positions on the line*,
  not node indexes. In a path, `from > to` is normal.
- The regular coverage of a route can have several runs on the same line, if there is a gap. It can also be empty, or miss a
  part of the path of a main route span: a primary route span need not be regular.
- `path` can be null, and `stops` can contain null. Few main route spans are affected, so this is easy to miss when testing. A route
  with neither a path nor regular coverage is listed, but nothing of it can be drawn.
- A route can have no main route span, if the pipeline left all of them out as duplicates of another route's (see
  [../RoutesAndHubs.md](../RoutesAndHubs.md), "Which main route spans are shown"). In the regional network, it is never listed,
  only its regular coverage counts; in the long-distance network, it is listed by its name only, but not for Germany.
- A main route span can pass a hub station without stopping. "Connected" means stopping there, so use `stops` and not `path`.
- A path can use the same section twice (see the reversals and `repeated-section` in
  [../NetworkDerivation.md](../NetworkDerivation.md), "Warnings").
- Junctions and terminals are not marked: count the sections at each node over the *whole* network, not over the part
  that is shown.
- Many hub stations are neither a junction nor a terminal.
- Neither names of nodes nor names of routes are unique: routes in different regions can have the same name. Use the index as the key.
- Most names of DB Fernverkehr's routes are only a number. Show names with `displayName`, which completes them, or
  under the heading of their category with `nameInCategory`.
- The name of a route includes the suffix of a variant: `a`, `b`, … or, if the short name ends with a letter, `-1`, `-2`, …
  Letters can be missing, because the pipeline numbers all rail routes, not only the regional ones.
- Two lines can connect the same two nodes. Drawn as straight lines, they would lie exactly on top of each other.

## How much data there is

Measured on the files of 2026-12-28, to judge what needs optimizing. This is the regional network; the long-distance one
has only 593 nodes and 138 routes, but shows 334 of its 698 line sections at once for Germany, and 675 for the entire
network:

| | |
|---|---|
| Size of `network.json` / `routes.json` | 481 / 234 kB, gzipped 151 / 59 kB |
| Nodes | 6458: 751 junctions, 279 terminals, 5428 stopping stations; all have coordinates |
| Lines / line sections | 1413 / 6841 |
| Routes / main route spans | 886 / 1313; 15 main route spans have no path, 66 routes have no regular coverage, and 14 have neither; 18 routes have no main route span |
| Main route spans of one route that have a path | at most 7; 13 routes have more than 4, and on 9 routes more than 4 share a section |
| Regional hub stations | 471, of which 99 are stopping stations |
| Names (with suffix) shared by several routes | 180; the most frequent, S1 and S3, by 11 routes each |
| Pairs of nodes connected by two lines | 12; there are no loops |
| Main route spans passing a hub station without stopping | 122 |
| Main route spans / routes on one section | at most 55 / 40, median 2 / 2 |
| One hub station selected: line sections shown | median 70, at most 541 (Karlsruhe Hbf) |
| One hub station selected: junctions, terminals and hub stations to label | median 19, at most 133 (Karlsruhe Hbf) |
| One hub station selected: longer side of the drawing | median 137 km, at most 291 km (Nürnberg Hbf) |

So everything can be decoded and indexed on loading, and one SVG element per piece of line is fine.

The pipeline leaves out the few international trains that would stretch the drawing much further, like European Sleeper
and WESTbahn (`excludedAgencies` in `network.json`). The longest line section left is 77 km (Dörfles-Esbach – Erfurt
Hbf). How the viewer deals with long routes is in [Spec.md](Spec.md), "Overly long routes".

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

GitHub Actions runs both, and the build, on every pull request and every push to `main` (`../.github/workflows/tests.yml`). When Claude
Code finishes a turn in which files of `web/` or the data files changed, a Stop hook
(`../.claude/hooks/web-check.sh`) runs them too, without the build, and has Claude fix any failure.

## Deployment

On every push to `main`, GitHub Actions runs the two network steps of the pipeline, builds the frontend with the data files
just written, and deploys it to GitHub Pages under `app/`, beside the HTML reports of the pipeline
(`../.github/workflows/pages.yml`).
