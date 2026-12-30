# Todo of the frontend

Increments to implement, test and review one at a time. The rules for todo files are in [../Todo.md](../Todo.md).

# Long-distance network viewer

This is increment 3 of the plan in [../Todo.md](../Todo.md), "Long-distance network". What it does is in
[Spec.md](Spec.md), "Long-distance network", and the reasons are in
[../LongDistanceNetwork.md](../LongDistanceNetwork.md), "Detail decisions".

## Open question

**Which stations are in Germany?** The station ID tells it: `de:`, or a numeric ID with the UIC country code 80. The
latter are border points like "Kehl(Gr)" and "Emmerich(Gr)". Proposal: count these and, as the only exception, Basel Bad
Bf, which has a Swiss ID. Without the border points, 6 border crossings such as Kehl(Gr) – Strasbourg would be missing,
and 3 routes. Without the exception, only Basel Bad Bf – Basel SBB would be.

## Increment: show only Germany or the entire network

The IDs are in `network.json` already, so neither the pipeline nor the file formats change.

1. **Decode:** `NetworkNode` gets `isInGermany`, set in `decode.ts` by a small function of the station ID, with tests for
   each kind of ID.
2. **Select:** a function in `select.ts` finds the routes that use a line section with an end in Germany, and
   `selectNetwork` can leave out all other line sections. Whether a station is a junction or terminal still depends on the
   entire network. Highlighting needs no change, because it only covers what is shown. `smallNetwork.ts` gets a border
   for the tests, with a route that crosses it, one entirely abroad, and one that comes back.
3. **State:** the long-distance `Viewer` gets a signal for the choice, with Germany as the default. It is kept while the
   regional network is shown. Changing it fits the drawing again and scrolls the list to the top. The highlighted route
   stays highlighted if it is still shown.
4. **View:** two radio buttons, "Germany" and "Entire network", above the list of routes. They stay visible while the list
   scrolls. The regional network doesn't have them.
5. **Documents:** update what [ReadMeDevelopment.md](ReadMeDevelopment.md) says about selecting and about how much is shown
   at once, and the introduction of [../LongDistanceNetwork.md](../LongDistanceNetwork.md). Delete this increment here and
   in [../Todo.md](../Todo.md).

Done when, with the data of 2026-12-30:

- At the start, 95 routes and 345 line sections are shown, and with the entire network 138 routes and 675 line sections.
- Basel SBB, Salzburg Hbf and Strasbourg are shown at the start, but nothing beyond them.
- Highlighting a route to Switzerland draws it up to Basel SBB, and after switching to the entire network, up to its end.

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
