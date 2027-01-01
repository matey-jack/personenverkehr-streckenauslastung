# Graphical timetable

What the graphical timetable of a line contains. 
How it is presented is in [web/spec.md](web/spec.md), "Graphical timetable". 
Nothing of this is implemented yet.

## Content

- The scope is one main route span: the timetable follows the path of its trips through the network, between its two end
  stations.
- It includes the trips of all other routes that run on these lines or parts of them, including those that don't stop 
  at any station there.
- While the route span defines the scope in space, the scope in time is given by the exact data of the trips.
- Hovering between two lines in the diagram (with the mouse pointer at a specific place and a specific time), will show 
  the distance between the lines but on the space axis at this time and on the time axis in this place.

