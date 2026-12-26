# Todo

Increments to implement, test and review one at a time.

Each increment lives in exactly one todo file: one that concerns only the pipeline or only the frontend goes to
`pipeline/todo.md` or `web/todo.md` (created with their first item), one that touches both
stays here as a whole and is not cut into a pipeline part and a frontend part.

Maybe create a visual glossary of all the terms, maybe as a simple Mermaid flowchart. But only after cleaning the doc.
Make sure to include all terms, even those defined outside the "definitions" section.

## Reconstructing lines, regional part

The `network` step of the pipeline derives the network and the services on it (see [pipeline/spec.md](pipeline/spec.md)).
What is left is to validate them with an interactive network viewer (see [web/spec.md](web/spec.md), "Network viewer"):

1. Review the warnings on the real data: join duplicate station IDs in `stationParts`, tune the rules. Findings go to
   `pipeline/gtfs_findings.md`.
2. Frontend scaffold: see below; the decoder and indexes, with tests against the JSON written from `mini_gtfs`.
3. Viewer: hub selection, drawing, fitting, labels.
4. Viewer: route list with highlighting, tooltip, mode toggle.

### Frontend project

The viewer starts a frontend of its own in `web/`, beside `pipeline/`, which the timetable pages later share, all on
the same network and timetable data. In one repository, the data format, the pipeline that writes it and the app that
reads it change in one commit, and the Pages workflow deploys both. (A repository of its own would need the data
published and versioned between the two.)

To set up with the frontend: its `ReadMe.md`, `ReadMe-development.md` and a `CLAUDE.md` pointing to the latter, as in
`pipeline/`; an `npm` entry in `.github/dependabot.yml`; a Stop hook for its checks beside `gradle-check.sh`, each
running only when files of its own part changed; a job in `tests.yml` running `npm ci`, `npm run check` (types, lint) and
`npm test`; in `pages.yml`, the `network` step and `npm run build`, with the app going to `site/app/`.

Stack: Vite with strict TypeScript as a static site on GitHub Pages; Preact (optionally with Signals) for both HTML 
and SVG; Vitest and biome. (I used this stack in a previous app to my great satisfaction.)

## Reconstructing lines, long-distance part

see pipeline/spec.md

## Adding junctions that are not stations

In the GTFS-derived data, lines always branch off at stations, which is an acceptable approximation for regional lines
where the distance from the station to the actual physical junction is not large. On long-distance lines this causes large inaccuracies, because the distances and thus errors are so much bigger. 

Since all line segments in our derived network originate from a hop in the GTFS timetable, all junctions that we add will replace at least two hop-based line segments with at least one junction and three new segments. For example, hops Leipzig–Erfurt and Halle–Erfurt are replaced with the new junction Planena and the sections Halle–Planena, Leipzig–Planena, and Planena–Erfurt. All new sections inserted this way need a length property, since we don't have travel time information to estimate the position of the junction. In the general case, there can be more hops that are replaced together by several junctions, including existing stations, and more than two sections. The Mannheim-Stuttgart line is a good example of this. In important case is also that a hop like Aschaffenburg to Würzburg or Karlsruhe to Mannheim is replaced by turning an existing station on a regional line into a junction and connecting it with a new junction on a "direct line". This allows the pathing algorithm to use the combination of regional and direct line instead of having to guess whether the hop defines its own line section or not.

Ironically, the data format for this will be exactly (or very close) to what Claude Fable suggest for the case. (But at the time I wasn't ready to see it.) I would create a separate json5 file for each subnetwork and include the following parts:
 - declaration of GTFS stations to connect to: station ID plus a short name to be used in the remainder of the file.
 - declaration of new junctions: a name and geo-coordinates. The name must be globally unique among junctions, so that the program can use `Abzweig $name` as an ID that will automatically be different from any station names.
 - list of hops that are to be replaced or re-routed via the new junctions. This data will also be accessed by the network-derivation algorithm, automatically taking the hint that this hop is to be routed via the declared subnetwork.
 - finally list of new sections with their length in km.
 


## Later

- [ ] Decide what to do about trains on separate tracks other than the S-Bahn of Berlin and Hamburg: the other S-Bahn
  networks still fill lines.
- Path finding for long-distance trains (which stations are passed without stopping).
- Train-physics model and fitting of acceleration, braking, maximum speed and buffer times.
- Input file formats for path hints, train parameters and exact line data.
- Graphical timetable visualization and critical-point (Zugfolgezeit) summary.
