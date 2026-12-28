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

### 2. The new main route spans

- `TripGroups.kt`: `service_days` has to keep the days themselves, not only their number, because trips are now counted
  together per date.
- `TripGroup` gets its number of trips on each date. Both places that build it have to fill it: `loadRoutes` for all
  routes and `deriveServices` for the regional ones, from a new field of `LoadedTrip` with all dates of the trip. (Its
  `dates` are only those added to the weekly pattern.)
- `RouteSpans.kt`: one function gives the largest number of trips that a route span reaches on the same weekday in at
  least `REGULAR_WEEKS` (5) weeks. The route span is regular from 1 on, and a main one from `MIN_MAIN_TRIPS` (8) on. This
  replaces `CANDIDATE_SHARE`.
- `route_spans.csv`: new columns for whether the route span is the primary one, and for that number of trips. The step
  prints how many routes have no regular route span.
- Tests: 4 and 5 weeks; 7 and 8 trips, also split over both directions or over two weekdays; several trips that only
  together run in 5 weeks; a route without a regular route span; a primary route span with fewer trip days than one that
  isn't regular.
- Run `routeSpans`, `hubStations` and `network` again. The ranks of the hub stations change with the main route spans. For
  the effect on the hub stations page and the threshold for long-distance routes, see step 6.

Expected for the regional routes, from a rough query: 3057 regular route spans, and 1342 main ones instead of 1173 (282
added, 113 dropped), at most 7 per route. 11 routes get another primary one, and 76 of 894 have no regular one.

Done when: the results are near these numbers, and the added and dropped route spans of some known routes look right.
RE5 Wesel – Koblenz and RB13 Augsburg – Augsburg-Hochzoll have to stay the primary ones, although none of their trips
runs in 5 weeks on its own.

### 3. The 10-date rule per hop

The rule is in [pipeline/spec.md](pipeline/spec.md), "Derivation from regional train data only". The code still applies it
to each stop pattern of a route.

- `Network.kt`: collect the dates and weekly patterns of each hop over all trips. `stopPatterns` no longer leaves out
  anything. `deriveNetwork` skips the hops left out by the rule, and ignores the hop chains that contain one of them.
- `Services.kt`: all regional routes are written with their main route spans, without a rule of their own. A main route
  span without a path is still listed, with `path` null.
- Remove the warning `route-span-left-out`: it is about stop patterns, and `unconnectable` covers the case that matters.
  The summary of the step counts the hops left out.
- Tests: a hop that reaches 10 dates only with trips of two stop patterns or two routes; a hop chain that is ignored
  because of one hop, so that the hop it would replace stays a line section.
- Frontend: check how routes look whose only main route span has no path. They are listed, but nothing can be drawn.

Expected, from a trial run: 6841 line sections instead of 6832 and 10 more stations. Added are Markt Schwaben – Erding (S2)
and the Brohltalbahn; five hops with stops in between are no longer line sections, such as Offenbach (Main) Hbf – Hanau
Hbf. The services have all 886 regional routes with trip times instead of 836. 16 main route spans have no path, 15 of
them not regular.

- Review four new line sections that may be diversions: Dormagen – Köln Süd, Langhagen – Plaaz, Hanau-Wolfgang –
  Großkrotzenburg, and Frankfurt Flughafen Fernbahnhof – Stadion.

Done when: the network differs from the old one only by these line sections, and the four are explained or left out.

### 4. Regular coverage

- `Services.kt`: for each route, collect the dates on which its trips use each line section, from the paths of its stop
  patterns. The section belongs to the regular coverage if these dates have the same weekday in at least `REGULAR_WEEKS`
  weeks. Use the same function as for the route spans.
- Use the paths of all stop patterns, also of the hops left out by the 10-date rule. In the trial run for step 3, every
  regularly used hop had a path; hops without one are not regularly used and are skipped.
- Store the sections really used instead of one range per line: several runs per line if there is a gap. The frontend can
  read this already, but its tests should cover it.
- A route without regularly used sections gets an empty coverage. Check that the frontend highlights it by the path of its
  primary route span.
- Total coverage is not computed until a feature needs it: trips left out of the network may have no path.
- Update the KDoc of `ServicesFile`, and in [web/ReadMe-development.md](web/ReadMe-development.md) the note on gaps and
  the table of amounts. Raise the version of `services.json`, because the meaning changes.

Expected, from a rough query by hops instead of line sections: about 15,500 pairs of a route and a hop, of 17,800 in total.

Done when: tooltip and highlighting show regular coverage only, and the case of RE5 between Bebra and Kassel in
[web/todo.md](web/todo.md) is explained or fixed.

### 5. Additions to the network graph frontend

 - the side bar should show all "main route spans" using their name and start and end.
 - when a route span is selected, it's span should be shown as before, including the regular coverage of its route. (Thus, clicking on each of the different main spans of the same route, will show different spans, but the same regular coverage.)
 - the graph shows the whole regular coverage of the shown routes and the paths of all their main route spans (see [web/spec.md](web/spec.md), "Network viewer"). So the regular coverage of a selected route never goes outside the graph.
   - `select.ts`: first find the routes with a main route span stopping at a selected hub station, then collect the line sections of these routes. `addsRouteSpans` (now `addsRouteCores`) becomes "adds a route".
   - `highlight.ts`: the check of the distance for parts outside of the graph is no longer needed. The cut at `MAX_HUB_DISTANCE_KM` moves to `select.ts` and applies to everything shown.
   - Test: for a selected hub station, everything highlighted for a shown route is among the shown line sections.
   - Expected, measured with the old coverage and without the cut: the median graph of one hub station grows from 59 to 80 line sections, the largest from 441 (Frankfurt (Main) Hbf) to 547 (Karlsruhe Hbf). Its greatest distance from the hub station goes from 100 to 107 km (median). Update the table of amounts in [web/ReadMe-development.md](web/ReadMe-development.md).
 - when a route span is selected, list all the route spans of that route with some details below the graph. The details should be the same as on the hub station page's route lists: min/median/max of the number of stops and running time between the route span's ends.
 
### 6. changes to the hub stations pipeline step

The step gets its route spans from `Route.mainSpans` (via `listedRoutes`), so steps 1 and 2 already change what the page
shows. The rules for rank, hub stations and isolated routes stay as they are. The page still says "route" for a main route
span. What is left to do:

- **Decide on the threshold for long-distance routes.** 8 trips are too many for them: only 7 of 136 long-distance routes
  would have more than one main route span. Together they would have 143 instead of 190. For example, line 62 would lose
  München – Salzburg, and line 55 would show only Dresden – Stuttgart, with 14% of its trip days. Compare lower values for
  route types 101 to 103. If they get a threshold of their own, it goes into the definition in [spec.md](spec.md).
  Start with a threshold of 4 and compare the results.
- `listedRoutes`: compare the short name of the route without the suffix when leaving out duplicates. Several GTFS routes
  can have the same name and ends, but the suffix depends on how many main route spans each has. So up to 14 pairs would be
  listed twice, such as RB110 and RB110b between Leipzig and Grimma. Keep the one with more trip days.
- Mark primary route spans that aren't regular, for example with "irregular" in small print. They are listed only because
  their route has no regular one, which is the case for 113 of 1129 routes. `ListedRoute` needs a field for this.
- Tests: `listedRoutes` with main route spans instead of the 60% rule, two routes with the same name and ends but another
  suffix, and the mark on the page.

Expected for all routes, from a trial run with the threshold of 8 and without the change to the duplicates: 1620 listed
route spans instead of 1455, 571 hub stations instead of 539, and 12 isolated routes instead of 15. 58 hub stations are
new, such as München Ostbahnhof and Landshut Hbf, and 26 are gone, such as Tharandt. The regional hub stations in
`services.json` go from 433 to about 470, also because of the routes added in step 3.

Done when: the numbers are near these, or explained by the decision on long-distance routes, and the pages of some known
hub stations (München Hbf, Hamburg Hbf, Düsseldorf Hbf) look right.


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
