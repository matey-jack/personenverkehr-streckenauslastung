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
