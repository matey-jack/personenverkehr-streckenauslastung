# Frontend spec

The pages of the frontend. The aim, the architecture and the terms used here are in [../spec.md](../spec.md).

# Graphical timetable

Graphical timetable for lines between two major stations. Those will include all passenger trains which pass there, even
if they don't stop on any station on the line. (Although we'll add the latter only in a later version.) For simplicity, 
start and end of the timetable are chosen by selecting a core route, so the timetable will follow the path of the core 
route's trips through the network graph. If the trip is more than three hours, we stop at the last junction or junction 
station that fits in the three-hour window and add UI for paging. This should then advance by approximately 90 minutes 
by starting the display with the last junction (station) of the core route's first 90 minutes. 

Standard German timetable pattern: stations on the horizontal axis; time on the vertical passing from top down.
On double-tracked lines we only show trains in one direction (buttons to select the direction), whereas for
single-tracked lines we show trains in both directions, because the train meets of both directions are crucial here.

In the visualizations critical points are marked: places where the train interval (Zugfolgezeit) is smallest. A summary
beneath the visualization lists all the critical points below a given threshold and thus gives an impression of the line
capacity. (A lot of short critical points means the line is used over capacity, because a delay of one train would
affect one or more other trains.)

What the timetable of a line contains is in [../spec.md](../spec.md), "Data Model for the Graphical Timetable".

Things to be designed:

- does it make sense to make a timetable for an entire day, so the user can scroll through the time axis? This would
  spare us the work of deciding which time to pick as a representative!
- it still leaves us the work of picking a representative day... unless we prepare the data in a way that the user can
  pick. But the date picker should show at least a color code for how many trips there are on the line compared to the
  median over all days.

# Visualizing the long-distance network

TODO: this section might not be up to date, but has some useful notes. When in doubt,
[../pipeline/spec.md](../pipeline/spec.md) or [../todo.md](../todo.md) 
supersede this.

Everything here is clipped at the border with only a select few foreign stations to be included: Basel Bad, Basel SBB,
Salzburg. All other eligible long-distance trains are capped at the border with an arrow and labeled there with the
final destination without showing that on the map. (And there will later be no operational graph timetables on the
foreign sections.)
