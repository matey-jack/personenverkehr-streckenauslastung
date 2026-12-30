# Todo of the frontend

Increments to implement, test and review one at a time. The rules for todo files are in [../Todo.md](../Todo.md).

# Long-distance network viewer

## Increments

### 2a. Select a route span and show its stops and hops

Only for the long-distance network. The parts that follow, 2b and 2c, also need the pipeline and are in
[../Todo.md](../Todo.md).

- Each pair of end stations in the list can be clicked to select this route span. Clicking the name of a route highlights
  all of its route spans, as now. If it has only one, that one is selected.
- All stations are drawn as the same circle, that of the hub stations now, whatever their kind.
- When a route span is selected, the stations on its path where it stops are filled circles, the passed ones are not.
  For now, a stop is a station of the typical stop sequence.
- Hovering over a line section or a passed station of the selected route span highlights the whole hop, from the stop
  before to the next one. The tooltip names both stops, the stations passed in between, and the travel time of the path.

Done when: for ICE 4, it is easy to see at which stations in Frankfurt it stops and which it only passes, and hovering
between Frankfurt and Hannover highlights the whole hop.

# Regional network viewer

What it does is in [Spec.md](Spec.md), "Network viewer". The design, the data and its
pitfalls are in [ReadMeDevelopment.md](ReadMeDevelopment.md).

## Increments

### POSTPONE: Overly long routes

New idea:
- when routes are longer than what `select.ts` cuts, don't actually cut them, but zoom the graph, so that the viewport 
  cuts them. We can still add labeled arrows to the edge of the viewport for them, but for now, let's keep it simple 
  and only use Zoom.
- Instead of the single "Fit" button for zooming make two: one that fits to a max of 150 km of the first selected hub 
  (or center of all hubs?), the other fits the entire graph. 

Old idea:
- Draw the arrows with their labels where the paths are cut. (`select.ts` already cuts them.)
- A hub station that adds no route, but with which a cut path or coverage is drawn further, has to be clickable: extend
  `addsRoute` in `select.ts` and the rule in [Spec.md](Spec.md), "Network viewer".
- Below the graph, the list of the main route spans that were cut, with their abridged stop order.

Done when: for München Hbf, RE2 is cut on its way to Hof, with an arrow labeled "Hof Hbf", and is in the list. After
selecting a hub station further north on it, it is drawn further.

After this, the viewer is complete, and the review of the warnings on the real data (see [../Todo.md](../Todo.md)) can
use it.

### POSTPONE: straight mode

- A toggle between the current drawing, with one piece per line section, and straight lines between the nodes: lines are
  cut at each hub station and wherever a path of a shown main route span starts, ends, turns or is cut. If two pieces connect
  the same two points, they are bent apart.
- A regular coverage that ends within a straight piece is drawn up to the matching fraction of its length.
- TODO before implementing: probably we should keep all junctions or at least some junctions when doing this.

Done when: the tooltip of a straight piece lists the routes of all its sections, and both lines between Bremerhaven-Wulsdorf
and Buxtehude can be told apart in both modes.

### POSTPONE: Labels and transition

- Labels for all nodes. Where they would overlap, the more important one stays: selected hub stations, then other hub
  stations by rank, then junctions and terminals. The others are shown while hovering over the node.
  Like the nodes, labels are placed in pixels, so that they keep their size and overlaps can be computed.
- Animated transition when the fitted area changes; none if the system asks for reduced motion.

Done when: Frankfurt (Main) Hbf, the hub station with the most labels, is readable, and adding a second hub station
moves smoothly.
