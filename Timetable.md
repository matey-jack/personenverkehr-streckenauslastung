# Graphical timetable

What the graphical timetable of a line contains and how we estimate the passing times. How it is presented is in
[web/Spec.md](web/Spec.md), "Graphical timetable". Nothing of this is implemented yet.

(Für die deutschen Leser: 'line' ist eine Strecke, nicht eine Linie. Letztere heißen 'route' im GTFS.)

## Content

TODO: merge with the matching section of [web/Spec.md](web/Spec.md) or redistribute information from both, so the
fundamental stuff is here and the presentation details are there. See [Todo.md](Todo.md), "Documentation".

- the scope is one main route span, between its two end stations.
- the timetable includes all other routes running on those lines or parts of them.
- for now, we start with routes that don't share track with long-distance trains, so there is much less guessing about
  the behavior of trains between stops.
- the shape of the time-position diagram shows which stations a train stops at.
- use green graphs for RB, RSB, and S-Bahn trains; red graphs for RE and IRE trains; black graphs for others.
- label each graph with the route_short_name.
- routes that branch on or off the line are drawn starting from the station they first or last stop on that line,
  labeled with an arrow and the trip's destination in that direction.
- while the route defines the scope in the space-dimension, the time-dimension will use the exact data of trips of this
  route and others that use the line.
- the first only needs to work for single- and double-tracked lines. We'll allow-list selectable routes manually at
  first. For now, the trips of the S-Bahn in Berlin and Hamburg are left out entirely: they run on tracks of their own
  beside the main lines.

## Estimating the passing times

For the purpose of this app, the difference between the published and operational timetable is that the operational one
has the passing times of all trains, even the ones that don't stop in a station. Estimating those needs two steps:

- knowing which path a train takes. We build a simplified data model of the rail network to do this.
- estimating the passing times at the intermediate stations. The first version simply splits the travel time between two
  stops in proportion to the median travel times of the line sections in between. Where this is not good enough, we add
  a simplified physical model of trains step by step: first using acceleration/deceleration and max speeds of stopping
  trains to estimate distances between stops; then using the acc/dec and max speeds of the fast train with those
  distances to get the passing times. Both calculations also need to include buffer times that need to be estimated or
  assumed with pre-defined constants.

Once we have that model, the estimations of the physical train parameters and buffer times need to be fitted to match
the published timetable.

For selected lines, exact distance and max speed information can be given and will replace the estimated distances. It
will also make our estimates of train properties more accurate by fitting against this data.
