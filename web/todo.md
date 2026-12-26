# Todo of the frontend

Increments to implement, test and review one at a time. The rules for todo files are in [../todo.md](../todo.md).

# Regional network viewer

What it does is in [spec.md](spec.md), "Network viewer". The data and its pitfalls are in
[ReadMe-development.md](ReadMe-development.md).

## Open questions for Robert

Each has a suggestion, which the plan below assumes. The answers go to the spec.

1. **Hub stations that are stopping stations** (96 of 440) get no label and, in straight-line mode, not even a dot, but
   further hub stations are selected by clicking them on the graph. Answered in spec.md.
2. **Too many labels**: up to 95 for a single hub station, more with several. Suggestion: draw all nodes, but leave out
   labels that would overlap a more important one (selected hub stations, then other hub stations by rank, then the
   rest). Hovering over a node always shows its name. Answered in spec.md.
3. **Suffixes in the tooltip**: removed from spec.md
4. **International trains** (European Sleeper, WESTbahn) stretch the drawing for Dresden, Aachen, Stuttgart and others
   across half of Europe. Answered in spec.md.

## Design

The steps from the data to the drawing are pure functions, tested without a browser. Only the last one is Preact:

1. **Load and decode** (`src/data/`): fetch both files, check `format` and `version`, turn columns into rows and flat runs
   into objects. Then add what the files leave out: the number of sections at each node, and the route cores and routes
   on each section.
2. **Project** (`src/geo/`): kilometres, once on loading.
3. **Select** (`src/network/`): from the selected hub stations to what is shown: the route cores stopping at one of them,
   their routes, the used ranges of lines, the nodes to label and the path ends.
4. **Lay out**: from that and the mode to pieces of line, each with its geometry and the sections it stands for.
   - Segment mode: one piece per section.
   - Straight mode: lines are cut wherever a path of a shown route core starts, ends or turns. If two pieces connect the
     same two points, they are bent apart.
5. **Draw**: each piece once, however many route cores use it, with a wide invisible stroke on top as the hover target.
   Only the lines are scaled by an SVG transform (`vector-effect: non-scaling-stroke`). Nodes and labels are placed in
   pixels, so that they keep their size and overlaps can be computed.

The state is the selected hub stations, the highlighted route, the mode and the hovered piece, as Preact Signals.
Everything else is computed from these.

Tests: `mini_gtfs` has only one line and no hub station, so the JSON written from it can't test the viewer. Instead:

- a small network written by hand in TypeScript, with a junction, parallel lines, a hub station that is a stopping
  station, a path end within a line, a route core without a path, and two routes with the same short name;
- checks on the two committed files: they decode, consecutive runs of a path meet, and each path starts and ends at the
  ends of its route core. This also notices when the pipeline changes the format without the frontend.

## Increments

### 1. A frontend that builds

`npm run build` fails at the moment: Vite's template landed in `web/personenverkehr-streckenauslastung/`, but the
configuration expects `src/` directly in `web/`.

- Move `src/` up to `web/`. Delete the demo page, its images and `public/`; the icon goes to `src/`.
- `vite.config.ts`: `base` and `publicDir`, see [ReadMe-development.md](ReadMe-development.md), "Vite setup".
- Add Preact Signals, Vitest and Biome, with the scripts `check` (types, lint) and `test`.
- `ReadMe.md` and `CLAUDE.md` as in `pipeline/`; update the paragraph about `web/` in [../ReadMe.md](../ReadMe.md).

Done when: `npm run check`, `npm test` and `npm run build` pass, and the page shows a heading.

### 2. Checks and deployment

- An `npm` entry in `.github/dependabot.yml`, grouped like the one for Gradle.
- A job in `tests.yml`: `npm ci`, `npm run check`, `npm test`, `npm run build`.
- A Stop hook beside `gradle-check.sh`, running only when files of `web/` or the two data files changed.
- `pages.yml`: the `network` step, then `npm run build`, with the app going to `site/app/`.

Done when: the heading is visible on GitHub Pages under `app/`, and the reports are still where they were.

### 3. Data

- Steps 1 and 2 of the design, with the tests on both the small network and the committed files.
- A message on the page if a file can't be loaded or has another version.

Done when: the page shows the numbers of nodes, lines, routes, route cores and hub stations, and they match the table in
[ReadMe-development.md](ReadMe-development.md).

### 4. Select hub stations and see the network

- Header: search box with autocomplete, then pills and "clear all".
- Steps 3 to 5 of the design in segment mode only, with nodes and dots, but without labels.
- Clicking a hub station on the graph adds it. The drawing is fitted, without a transition yet.

Done when: starting from Erfurt Hbf, the network can be grown by clicking, and removing all pills leads back to the
search box.

### 5. Labels and transition

- Labels for the nodes, leaving out overlapping ones (question 2). Names of the other nodes on hovering.
- Animated transition when the fitted area changes; none if the system asks for reduced motion.

Done when: Frankfurt (Main) Hbf, the hub station with the most labels, is readable, and adding a second hub station
moves smoothly.

### 6. Sidebar with the routes

- The list of the shown routes, naturally sorted (`Intl.Collator` with `numeric`). Routes with the same short name are
  told apart by the end stations of their route cores.
- Clicking a route highlights it: the paths of its route cores bold, over the rest of its coverage thin, everything else
  dimmed. Clicking it again ends this. The coverage may leave the shown network; the drawing is not fitted to it.

Done when: this works for a route whose coverage is larger than its route cores.

### 7. Tooltip and straight mode

- The tooltip on a piece: route cores, separator, other routes, with the suffixes of question 3.
- The mode toggle, and the straight mode of step 4 of the design. A coverage that ends within a straight piece is drawn
  up to the matching fraction of its length.

Done when: the tooltip of a straight piece lists the routes of all its sections, and both lines between Bremerhaven-Wulsdorf
and Buxtehude can be told apart in both modes.

After this, the viewer is complete, and the review of the warnings on the real data (see [../todo.md](../todo.md)) can use it.
