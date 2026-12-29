# Graphical timetable

What the graphical timetable of a line contains and how we estimate the passing times. How it is presented is in
[web/Spec.md](web/Spec.md), "Graphical timetable". Nothing of this is implemented yet.

## Content

- The scope is one main route span: the timetable follows the path of its trips through the network, between its two end
  stations.
- It includes the trips of all other routes that run on these lines or parts of them. Those that don't stop at any
  station there are only added in a later version.
- While the route span defines the scope in space, the scope in time is given by the exact data of the trips.
- For now, we start with routes that don't share track with long-distance trains, so there is much less guessing about
  the behavior of trains between stops.
- The first version only needs to work for single- and double-tracked lines. We'll allow-list selectable routes manually
  at first. For now, the trips of the S-Bahn in Berlin and Hamburg are left out entirely: they run on tracks of their
  own beside the main lines.
- **Critical points** are the places where the train interval (Zugfolgezeit) is smallest. Together, they give an
  impression of the line capacity: a lot of short critical points means the line is used over capacity, because a delay
  of one train would affect one or more other trains.

## Estimating the passing times

For the purpose of this app, the difference between the published and operational timetable is that the operational one
has the passing times of all trains, even the ones that don't stop in a station. Estimating those needs two steps:

- knowing which path a train takes. This is the trip pathing, see [NetworkDerivation.md](NetworkDerivation.md), "Finding
  the path of a trip".
- estimating the passing times at the stations in between. The first version has no physical model: it simply splits the
  travel time between two stops in proportion to the median travel times of the line sections in between.

Where this is not good enough, we add a simplified physical model of trains step by step, only as needed: first using
acceleration/deceleration and max speeds of stopping trains to estimate distances between stops; then using the acc/dec
and max speeds of the fast train with those distances to get the passing times. Both calculations also need to include
buffer times that need to be estimated or assumed with pre-defined constants.

Once we have that model, the estimations of the physical train parameters and buffer times need to be fitted to match
the published timetable.

For selected lines, exact distance and max speed information can be given and will replace the estimated distances. It
will also make our estimates of train properties more accurate by fitting against this data.
