# Todo

Increments to implement, test and review one at a time.

Each increment lives in exactly one todo file: one that concerns only the pipeline or only the frontend goes to
`pipeline/todo.md` or `web/todo.md` (created with their first item), one that touches both
stays here as a whole and is not cut into a pipeline part and a frontend part.

Maybe create a visual glossary of all the terms, maybe as a simple Mermaid flowchart. But only after cleaning the doc.
Make sure to include all terms, even those defined outside the "definitions" section.

## 1. the graph shows the whole regular coverage of the shown routes and the paths of all their main route spans 

see [web/spec.md](web/spec.md), "Network viewer". 
So the regular coverage of a selected route never goes outside the graph.

- `select.ts`: first find the routes with a main route span stopping at a selected hub station, then collect the line sections of these routes. `addsRouteSpans` becomes "adds a route".
- `highlight.ts`: the check of the distance for parts outside the graph is no longer needed. The cut at `MAX_HUB_DISTANCE_KM` moves to `select.ts` and applies to everything shown.
- Test: for a selected hub station, everything highlighted for a shown route is among the shown line sections.
- Expected, measured with the old coverage and without the cut: the median graph of one hub station grows from 59 to 80 line sections, the largest from 441 (Frankfurt (Main) Hbf) to 547 (Karlsruhe Hbf). Its greatest distance from the hub station goes from 100 to 107 km (median). Update the table of amounts in [web/ReadMe-development.md](web/ReadMe-development.md).

## 2. Route highlighting with different colors for each span

to decide: which color to use for the "remaining regular coverage" of the route? Maybe simply the one from the first 
span? Or use black and the same line thinkness as the others? Let's go with the first, first!

Each route span of the selected route should be shown in a different color. Where several share a line section, they 
should show side-by side with reduced line thickness. 

To keep it uncluttered, we might cap this at showing only 3 route spans? how many of the shown ones does that exclude?

## 3. Route details in the network graph frontend

When a route span is selected, list all the route spans of that route with some details below the graph. The details 
should be the same as on the hub station page's route lists: min/median/max of the number of stops, running time 
between the route span's ends, agency, etc.


# Later iterations

- [ ] Decide what to do about trains on separate tracks other than the S-Bahn of Berlin and Hamburg: the other S-Bahn
  networks still fill lines.
- Path finding for long-distance trains (which stations are passed without stopping).
- Train-physics model and fitting of acceleration, braking, maximum speed and buffer times.
- Input file formats for path hints, train parameters and exact line data.
- Graphical timetable visualization and critical-point (Zugfolgezeit) summary.

# Optional small features

## automatic RE/RB splitting for overlapping routes with the same shortName

If routes of such a group have their trips stopping considerably more often, use RB for those route and RE for the others.
(In most cases the group has just two members, so the split into RE/RB prefixes can replace the a/b suffix.)

Those cases should be logged to a file together with a summarized rationale (depending on how "considerably more often" is formalized). 
