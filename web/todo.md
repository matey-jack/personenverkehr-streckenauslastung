# Todo of the frontend

Increments to implement, test and review one at a time. The rules for todo files are in [../todo.md](../todo.md).

# Regional network viewer

What it does is in [spec.md](spec.md), "Network viewer". The data and its pitfalls are in
[ReadMe-development.md](ReadMe-development.md).

## Design

The steps from the data to the drawing are pure functions, tested without a browser. Only the last one is Preact:

1. **Load and decode** (`src/data/`): fetch both files, check `format` and `version`, turn columns into rows and flat runs
   into objects. Then add what the files leave out: the number of sections at each node, and the route cores and routes
   on each section.
2. **Project** (`src/geo/`): kilometres, once on loading.
3. **Select** (`src/network/`): from the selected hub stations to what is shown: the route cores stopping at one of them,
   their paths cut at `MAX_HUB_DISTANCE_KM` with the arrows, their routes, the used ranges of lines, the
   nodes (junctions, terminals and hub stations) and the path ends.
4. **Lay out**: from that and the mode to pieces of line, each with its geometry and the sections it stands for.
   - Segment mode: one piece per section. ==> This looks much better and so we only do that for now!
   - Straight mode: lines are cut at each hub station and wherever a path of a shown route core starts, ends, turns or
     is cut. If two pieces connect the same two points, they are bent apart.
     TODO before implementing: probably we should keep all junctions or at least some junctions when doing this.
5. **Draw**: each piece once, however many route cores use it, with a wide invisible stroke on top as the hover target.
   Only the lines are scaled by an SVG transform (`vector-effect: non-scaling-stroke`). Nodes and labels are placed in
   pixels, so that they keep their size and overlaps can be computed.

The state is the selected hub stations, the highlighted route, the mode, the zoom and the hovered piece, as Preact
Signals. Everything else is computed from these.

Tests: `mini_gtfs` has only one line and no hub station, so the JSON written from it can't test the viewer. Instead:

- a small network written by hand in TypeScript, with a junction, parallel lines, a hub station that is a stopping
  station, a path end within a line, a route core without a path, two routes with the same short name, and a route core
  reaching far beyond the distance on both sides of a hub station;
- checks on the two committed files: they decode, consecutive runs of a path meet, and each path starts and ends at the
  ends of its route core. This also notices when the pipeline changes the format without the frontend.

## Increments

### find out why some routes stretch beyond the graph and if we want it like that.

or should we adapt the definition of how far the graph stretches to include all segments of all contained routes?

also: 
- the line Bebra to Kassel shows RE5 in the top part of its tooltip (route cores), but selecting RE5 doesn't 
  highlight this line, not even as non-core stops.
- the lines Meiningen–Eisenach and Eisfeld–Sonneberg aren't shown – is this because they were under construction during 
  the validity of the timetable data?

### Overly long routes

- Cut the paths in step 3 of the design, and draw the arrows with their labels.
- A hub station that adds no route core, but with which a cut path is drawn further, has to be clickable: extend
  `addsRouteCores` in `select.ts` and the rule in [spec.md](spec.md), "Network viewer".
- Below the graph, the list of the route cores that were cut, with their abridged stop order.

Done when: for München Hbf, RE2 is cut on its way to Hof, with an arrow labeled "Hof Hbf", and is in the list. After
selecting a hub station further north on it, it is drawn further.

After this, the viewer is complete, and the review of the warnings on the real data (see [../todo.md](../todo.md)) can use it.

### POSTPONE: straight mode

- The mode toggle, and the straight mode of step 4 of the design. A coverage that ends within a straight piece is drawn
  up to the matching fraction of its length.

Done when: the tooltip of a straight piece lists the routes of all its sections, and both lines between Bremerhaven-Wulsdorf
and Buxtehude can be told apart in both modes.

### POSTPONE: Labels and transition

- Labels for all nodes. Where they would overlap, the more important one stays: selected hub stations, then other hub
  stations by rank, then junctions and terminals. The others are shown while hovering over the node.
- Animated transition when the fitted area changes; none if the system asks for reduced motion.

Done when: Frankfurt (Main) Hbf, the hub station with the most labels, is readable, and adding a second hub station
moves smoothly.
