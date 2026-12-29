# Todo

Increments to implement, test and review one at a time.

Each increment lives in exactly one todo file: one that concerns only the pipeline or only the frontend goes to
`pipeline/todo.md` or `web/todo.md` (created with their first item), one that touches both
stays here as a whole and is not cut into a pipeline part and a frontend part.

Maybe create a visual glossary of all the terms, maybe as a simple Mermaid flowchart. But only after cleaning the doc.
Make sure to include all terms, even those defined outside the "definitions" section.

## 1. feature ambiguous line sections

see [feature-ambiguous-line-section.md](feature-ambiguous-line-section.md)

## 2. feature manual pathing

see [feature-manual-pathing.md](feature-manual-pathing.md)

The warnings of both features are in [network-warnings.md](network-warnings.md).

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

## route details in the network graph frontend

postponed because it needs an update of the pipeline to web data structure.

When a route span is selected, list all the route spans of that route with some details below the graph. The details
should be the same as on the hub station page's route lists: min/median/max of the number of stops, running time
between the route span's ends, agency, etc.

