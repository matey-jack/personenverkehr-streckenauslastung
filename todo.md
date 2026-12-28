# Todo

Increments to implement, test and review one at a time.

Each increment lives in exactly one todo file: one that concerns only the pipeline or only the frontend goes to
`pipeline/todo.md` or `web/todo.md` (created with their first item), one that touches both
stays here as a whole and is not cut into a pipeline part and a frontend part.

Maybe create a visual glossary of all the terms, maybe as a simple Mermaid flowchart. But only after cleaning the doc.
Make sure to include all terms, even those defined outside the "definitions" section.

## Document and, if necessary, consistently use data pre-processing

Document how the pipeline data model differs from the raw parquet files, with things linke station name resolution and 
whatever else might exist. 
We should also make sure that all user-facing artifacts (both static HTML and the json-based frontend) use the same 
pre-processing, like station deduplication. 

Make route names consistent in the hub stations HTML and the network graph viewer:
 - two routes with the same shortName in the same region should be disambiguated with an "a, b, c, ..." suffix as they 
   are in the hub station list already. (For now, we don't test if the routes are in the same region, but we assume 
   that everything stopping at the same hub or showing on the same reginal graph is the same region.)
 - TODO: how can we make sure that both the static HTML and the network graph use the same suffixes if their definition 
   of "region" is different? 

## Additions to the network graph frontend

 - the sidebar should show all "main route spans" using their name and start and end.
 - when a route span is selected, it's span should be shown as before, including the regular coverage of its route. (Thus, clicking on each of the different main spans of the same route, will show different spans, but the same regular coverage.)
 - the graph shows the whole regular coverage of the shown routes and the paths of all their main route spans (see [web/spec.md](web/spec.md), "Network viewer"). So the regular coverage of a selected route never goes outside the graph.
   - `select.ts`: first find the routes with a main route span stopping at a selected hub station, then collect the line sections of these routes. `addsRouteSpans` becomes "adds a route".
   - `highlight.ts`: the check of the distance for parts outside of the graph is no longer needed. The cut at `MAX_HUB_DISTANCE_KM` moves to `select.ts` and applies to everything shown.
   - Test: for a selected hub station, everything highlighted for a shown route is among the shown line sections.
   - Expected, measured with the old coverage and without the cut: the median graph of one hub station grows from 59 to 80 line sections, the largest from 441 (Frankfurt (Main) Hbf) to 547 (Karlsruhe Hbf). Its greatest distance from the hub station goes from 100 to 107 km (median). Update the table of amounts in [web/ReadMe-development.md](web/ReadMe-development.md).

## Route details in the network graph frontend

- when a route span is selected, list all the route spans of that route with some details below the graph. The details should be the same as on the hub station page's route lists: min/median/max of the number of stops and running time between the route span's ends.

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
