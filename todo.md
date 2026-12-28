# Todo

Increments to implement, test and review one at a time.

Each increment lives in exactly one todo file: one that concerns only the pipeline or only the frontend goes to
`pipeline/todo.md` or `web/todo.md` (created with their first item), one that touches both
stays here as a whole and is not cut into a pipeline part and a frontend part.

Maybe create a visual glossary of all the terms, maybe as a simple Mermaid flowchart. But only after cleaning the doc.
Make sure to include all terms, even those defined outside the "definitions" section.

## Consistent route names

Make route names consistent in the hub stations HTML and the network graph viewer:
 - two routes with the same shortName in the same region should be disambiguated with an "a, b, c, ..." suffix as they 
   are in the hub station list already. 
 - count two routes with the same shortName as variants if the set of stops of all their trips intersects and extend this transitively. 
   Routes of the same shortName that don't share a stop below to different numbering groups.
 - compute the groups and suffixes in the shared pre-processing, from all rail routes and not just the regional ones.
   The network step loads only the regional routes, so grouping there could give a route a different suffix than in the hub stations report.
 - drop all route suffixes that were added in the old "route core / core route" logic (now route spans). 
   Instead of suffixes, route spans will be differentiated by naming their end points in all reports.
 - change the route list in the hub stations report and in the sidebar of the network graph to show route shortNames and route spans using the above conventions.

## automatic RE/RB splitting for overlapping routes with the same shortName

If routes of such a group have their trips stopping considerably more often, use RB for those route and RE for the others.
(In most cases the group has just two members, so the split into RE/RB prefixes can replace the a/b suffix.)

Those cases should be logged to a file together with a summarized rationale (depending on how "considerably more often" is formalized). 

## Additions to the network graph frontend

 - when a route span is selected, it's span should be shown as before, including the regular coverage of its route. (Thus, clicking on each of the different main spans of the same route, will show different spans, but the same regular coverage.)
 - the graph shows the whole regular coverage of the shown routes and the paths of all their main route spans (see [web/spec.md](web/spec.md), "Network viewer"). So the regular coverage of a selected route never goes outside the graph.
   - `select.ts`: first find the routes with a main route span stopping at a selected hub station, then collect the line sections of these routes. `addsRouteSpans` becomes "adds a route".
   - `highlight.ts`: the check of the distance for parts outside the graph is no longer needed. The cut at `MAX_HUB_DISTANCE_KM` moves to `select.ts` and applies to everything shown.
   - Test: for a selected hub station, everything highlighted for a shown route is among the shown line sections.
   - Expected, measured with the old coverage and without the cut: the median graph of one hub station grows from 59 to 80 line sections, the largest from 441 (Frankfurt (Main) Hbf) to 547 (Karlsruhe Hbf). Its greatest distance from the hub station goes from 100 to 107 km (median). Update the table of amounts in [web/ReadMe-development.md](web/ReadMe-development.md).

## Route details in the network graph frontend

- when a route span is selected, list all the route spans of that route with some details below the graph. The details should be the same as on the hub station page's route lists: min/median/max of the number of stops and running time between the route span's ends.


## Later

- [ ] Decide what to do about trains on separate tracks other than the S-Bahn of Berlin and Hamburg: the other S-Bahn
  networks still fill lines.
- Path finding for long-distance trains (which stations are passed without stopping).
- Train-physics model and fitting of acceleration, braking, maximum speed and buffer times.
- Input file formats for path hints, train parameters and exact line data.
- Graphical timetable visualization and critical-point (Zugfolgezeit) summary.
