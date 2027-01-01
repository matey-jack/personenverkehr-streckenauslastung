# Todo of the frontend

Increments to implement, test and review one at a time. The rules for todo files are in [../todo.md](../todo.md).

# Infrastructure viewer

What it does is in [Spec.md](Spec.md), "Infrastructure viewer".

## Increments

### Make overlapping elements visible

Some operational points have the same coordinates, which hides elements of the map, see
[readme-development.md](readme-development.md), "Things to watch out for in the data".

- For the analyst, before implementing: design how this can look good, and add it to the spec.
- Line sections that have the same coordinates at both ends are drawn side by side, also if they don't connect the same two
  operational points. In the data valid from 2027, this concerns 118 line sections in 50 groups.
- From a higher zoom level on, operational points at the same place are set slightly apart, so that each of them can be
  seen and hovered over.
- This can also show the 123 line sections between two operational points at the same place, which have no length now.

Done when: every operational point and every line section can be seen and hovered over at some zoom level.

# Route viewer

What it does is in [Spec.md](Spec.md), "Route viewer". It is not built yet. The files named here are in the Git tag
`before-infrastructure-viewer`, see [../todo.md](../todo.md), "Next steps".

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
  `addsRoute` in `select.ts` and the rule in [Spec.md](Spec.md), "Route viewer".
- Below the graph, the list of the main route spans that were cut, with their abridged stop order.

Done when: for München Hbf, RE2 is cut on its way to Hof, with an arrow labeled "Hof Hbf", and is in the list. After
selecting a hub station further north on it, it is drawn further.

After this, the viewer is complete.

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

### POSTPONE: Merging same-city stations depending on zoom level

When stations in the same city are very close together because of the zoom level, they should be replaced with a single 
hub that is just the city name and has all the lines going into it.
When zooming in enough, the separate stations should become visible again. 
This applies to all stations of a city at once, no subgroups.

### POSTPONE: Slightly move stations apart in the graph

Depending on zoom level: 
IF two or more stations are too close for their connecting lines to be easily distinguished 
(and their labels would overlap) 
AND there is enough empty space around this station group 
THEN position the station markers slightly apart from each other, shifted away from their geographical position.
