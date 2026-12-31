# Graphical timetable

What the graphical timetable of a line contains. 
How it is presented is in [web/Spec.md](web/Spec.md), "Graphical timetable". 
Nothing of this is implemented yet.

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
