# Todo

Increments to implement, test and review one at a time.

Each increment lives in exactly one todo file: one that concerns only the pipeline or only the frontend goes to
`pipeline/todo.md` or `web/todo.md` (created with their first item), one that touches both
stays here as a whole and is not cut into a pipeline part and a frontend part.

Maybe create a visual glossary of all the terms, maybe as a simple Mermaid flowchart. But only after cleaning the doc.
Make sure to include all terms, even those defined outside the "definitions" section.

## Route spans and regular coverage in the code

The specs already have the new terms and rules ([spec.md](spec.md), "Timetable terms"). The code and the committed data
still have route cores, their candidates (60% of the trip days) and the old coverage.

### 1. Rename only

No result changes, so the regenerated files must differ from the old ones only in names.

- Pipeline: `RouteCores.kt` becomes `RouteSpans.kt`, `RouteCore` `RouteSpan`, `Route.cores` `Route.mainSpans`,
  `ServiceCore` `ServiceSpan`; the step `routeCores` becomes `routeSpans` and writes `route_spans.csv` (delete
  `route_cores.csv`); the warning `route-core-left-out` becomes `route-span-left-out`.
- Pipeline, for "hop chain": `SpanRule` becomes `HopChainRule`, the function `spans` `hopChains`, and the warnings
  `inconsistent-spans` and `faster-span` `inconsistent-hop-chains` and `faster-hop-chain`.
- `services.json`: `routeCores` becomes `mainRouteSpans`, and its version 2. In the same commit, the frontend: `files.ts`,
  `decode.ts`, `model.ts`, `src/network/`, `state.ts`, `NetworkGraph.tsx`, `Tooltip.tsx` and their tests
  (`addsRouteCores` becomes `addsRouteSpans`).
- KDoc, comments and messages, including the references to the renamed heading "Ideas on meaningfully grouping the Routes
  (via their main route spans)". The names of files, steps and code in the ReadMes and in `web/todo.md`.

Done when: no "core" or "candidate" is left in this meaning, and the checks of both parts pass.

### 2. Regular trips and the new main route spans

- `TripGroups.kt`: besides the number of days, `service_days` gives for each service the weekdays on which it runs in at
  least `REGULAR_WEEKS` (5) weeks. A trip is regular if there is at least one.
- `TripGroup` gets the number of its regular trips per weekday. Both places that build it have to fill it: `loadRoutes`
  for all routes and `deriveServices` for the regional ones, from a new field of `LoadedTrip`.
- `RouteSpans.kt`: choose the primary and the main route spans by the new rules, with `MIN_REGULAR_TRIPS` (8) instead of
  `CANDIDATE_SHARE`. The busiest weekday is the one with the most regular trips of the route span.
- `route_spans.csv`: new columns for whether the route span is primary and regular, and for its regular trips on the
  busiest weekday. The step prints how many routes have no regular route span.
- Tests: 4 and 5 weeks; 7 and 8 trips, also split over both directions or over two weekdays; a route without regular
  trips; a primary route span with fewer trip days than one that isn't regular.
- Run `routeSpans`, `hubStations` and `network` again. The ranks of the hub stations change with the main route spans, also
  for long-distance routes, for which the threshold of 8 has not been looked at yet.

Expected for the regional routes, from a rough query: 1330 main route spans instead of 1173 (279 added, 122 dropped), at
most 7 per route, and another primary one for 22 routes.

Done when: the results are near these numbers, and the added and dropped route spans of some known routes look right.

### 3. Regular coverage

- `Services.kt`: the coverage of a route comes only from the stop patterns with a regular trip, using only their regular
  trips. The other patterns kept by the 10-date rule still get a path, because the check for unused line sections needs it.
- Store the sections really used instead of one range per line: several runs per line if there is a gap. The frontend can
  read this already, but its tests should cover it.
- The 10-date rule has to keep every stop pattern with a regular trip. Now it can drop one that runs on 5 to 9 dates.
- A route without regular trips gets an empty coverage. Check that the frontend can highlight it by its primary route span.
- Total coverage is not computed until a feature needs it: trips left out of the network may have no path.
- Update the KDoc of `ServicesFile`, and in [web/ReadMe-development.md](web/ReadMe-development.md) the note on gaps and
  the table of amounts. Raise the version of `services.json`, because the meaning changes.

Done when: tooltip and highlighting show regular coverage only, and the case of RE5 between Bebra and Kassel in
[web/todo.md](web/todo.md) is explained or fixed.

## Reconstructing lines, regional part

The `network` step of the pipeline derives the network and the services on it (see [pipeline/spec.md](pipeline/spec.md)).
What is left is to validate them with an interactive network viewer (see [web/spec.md](web/spec.md), "Network viewer"):

1. Review the warnings on the real data: join duplicate station IDs in `stationParts`, tune the rules. Findings go to
   `pipeline/gtfs_findings.md`.
2. Build the viewer: see [web/todo.md](web/todo.md).

### Frontend project

The viewer starts a frontend of its own in `web/`, beside `pipeline/`, which the timetable pages later share, all on
the same network and timetable data. In one repository, the data format, the pipeline that writes it and the app that
reads it change in one commit, and the Pages workflow deploys both. (A repository of its own would need the data
published and versioned between the two.)

Stack: Vite with strict TypeScript as a static site on GitHub Pages; Preact (optionally with Signals) for both HTML 
and SVG; Vitest and biome. (I used this stack in a previous app to my great satisfaction.)

## Reconstructing lines, long-distance part

see pipeline/spec.md

## Adding junctions that are not stations

To be done after the regional network is properly validated.

## Later

- [ ] Decide what to do about trains on separate tracks other than the S-Bahn of Berlin and Hamburg: the other S-Bahn
  networks still fill lines.
- Path finding for long-distance trains (which stations are passed without stopping).
- Train-physics model and fitting of acceleration, braking, maximum speed and buffer times.
- Input file formats for path hints, train parameters and exact line data.
- Graphical timetable visualization and critical-point (Zugfolgezeit) summary.
