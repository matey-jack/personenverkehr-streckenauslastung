# Frontend spec

The pages of the frontend. The aim and the architecture are in [../spec.md](../spec.md), the terms used
here in [../Domain.md](../Domain.md).

# Network viewer

An interactive page to validate the derived network: the user selects a set of hub stations, and the page shows the
network of the regional routes that have a main route span connected to one of them. These are the **shown routes**.

Header:
 - When no hub station is selected, this shows a search box (labeled "starting hub station") for hub stations with 
   autocomplete. (Sort the stations by rank, display top N matching.)
 - As soon as the first hub station is selected, display no search box, only the list of hub stations as pills (with 
   some background color and an X icon next to each). Additionally, a "clear all" button.

Main area:
- The network is drawn as SVG using the station coordinates: the line sections in the regular coverage of the shown
  routes, and those on the paths of all their main route spans. (The latter matter for a primary route span that isn't
  regular.) So nothing that is highlighted for a shown route lies outside of the graph.
- All junctions and terminals and hub stations on the shown lines are labeled nodes. A main route span that ends at
  a stopping station just ends there, unlabeled: the graph shows the end, and the name of the route span includes its
  end stations. When there are too many labels close to each other, hubs of lower rank can be shown only while hovering 
  the node.
- The drawing is fitted to all drawn stations (nodes, path ends and stops) whenever these change,
  with a short animated transition.
- The mouse wheel zooms around the mouse pointer position; like pinching on a touchpad does the same. Dragging pans the 
  graph. A press that hardly moves is still a click.
  Buttons zoom in and out and fit the drawing again. Highlighting a route and resizing the window keep the zoom;
  selecting or removing a hub station fits the drawing again, so that no added line is out of sight.
- Zooming out goes beyond the fitted drawing. The drawing can't be moved out of sight.
- The stops between the nodes are drawn as small dots.

Sidebar:
- A list of all shown routes in natural order of their names (RE3 before RE16), each with the end stations of all its main
  route spans. The names have the suffixes of variants (see [../spec.md](../spec.md), "Details of routes and route
  spans"), as on the hub stations page of the pipeline. A vertical strip in front of each pair of end stations, as high
  as its text, shows which lines belong together. Clicking one highlights it, until it is clicked again, and dims the
  rest.
  - The first main route spans, up to `MAX_COLORED_SPANS`, each have a color of their own: their paths are drawn bold in it,
    and so are their strips in the list, as a legend. The other strips stay gray. The primary route span
    comes first, the others follow by trip days.
  - Where several of them share a line section, they are drawn side by side and less bold, in the same order along the
    whole route.
  - The paths of the other main route spans and the rest of the regular coverage are drawn thin, in the first color.

  For validation, a tooltip shows the agency of the route.

Behavior:
 - Only the first hub station of the graph is selected via the search box. Others are selected by clicking them on the 
   graph. (The rationale for this is organic growth of the graph, no accidentally adding remote stations.)
 - A hub station is drawn paler and can't be clicked if all routes with a main route span connected to it are shown
   already: it would add nothing.
 - Hovering over a line section shows a tooltip with the names of the routes that have a main route span passing there
   and, below a separator, of the other routes with this line section in their regular coverage. Names are listed once each;
   one that is on both sides of the separator is listed only above it.
 - Hovering over a station shows a tooltip with its name instead. Junctions and terminals have a larger area for this.

## Overly long routes

European Sleeper and WESTbahn trains count as regional in the data, which stretches the Dresden map to 751 km and some
others also very wide. We should filter most of those in the pipeline, but just in case those heuristics fail, the
frontend limits the graph to the surroundings of the selected hub stations:

- Regular coverage and paths are drawn only as far as their stations are within `MAX_HUB_DISTANCE_KM` of at least one
  selected hub station, as the crow flies. This applies to all shown routes, so long regional routes are cut as well.
- Where the path of a main route span is cut, an arrow starts at the last station within the distance. It points in the
  geographic direction of the route span's last stop on that side (the destination) and is labeled with its name. Main
  route spans cut at the same station with the same destination share an arrow.
- The arrows have a fixed length on the screen, and the drawing is fitted without the destinations.
- Where only the regular coverage is cut, there is no arrow.

As a validation measure, the main route spans that have been cut are listed by name and abridged stop order below the graph.
The abridged stop order is the first and last stop as well as any intermediate stops that are hubs in the graph. (If it
doesn't stop at a hub, list all stations on the graph where it passes). List those stations in order of the route.

# Visualizing the long-distance network

TODO: this section might not be up to date, but has some useful notes. We'll build the regional network viz first and 
then update this using the experience from the former.

When in doubt, [../pipeline/spec.md](../pipeline/spec.md) or [../todo.md](../todo.md) supersede this.

Everything here is clipped at the border with only a select few foreign stations to be included: Basel Bad, Basel SBB,
Salzburg. All other eligible long-distance trains are capped at the border with an arrow and labeled there with the
final destination without showing that on the map. (And there will later be no operational graph timetables on the
foreign sections.)

We can build a test page from this which shows the list of all long-distance routes in a sidebar and an SVG of the
network on the main page. Use the station coordinates to place stations in the SVG. Show only one station by city and
label it with only the name of the city. When a route is selected and shown on the map, show the actual names of the
stations in each city, but only one per city, preferring Hbf if there are more than one. When that doesn't break all
ties, I'll give override rules later.
Lines of the map can be visually differentiated between mixed line (with regional traffic, this actually includes
some high-speed lines, so we don't need to manually add those), pure high-speed line (no regional stops), and yet
unclassified "large" hops of "Sprinter" type trains.

On the sidebar, include a filter asking for a minimal number of trips on a minimal number of days. This way we can start
from the major routes and dial it up over time.


# Graphical timetable

NOTE: we might do both network graphs first (definitely the regional one) to judge data quality and improve it. Results 
from that might change the following spec.

Graphical timetable for lines between two major stations. Those will include all passenger trains which pass there, even
if they don't stop on any station on the line. (Although we'll add the latter only in a later version.) For simplicity,
start and end of the timetable are chosen by selecting a main route span, so the timetable will follow the path of the
route span's trips through the network graph. If the trip is more than three hours, we stop at the last junction or junction
station that fits in the three-hour window and add UI for paging. This should then advance by approximately 90 minutes
by starting the display with the last junction (station) of the route span's first 90 minutes.

Standard German timetable pattern: stations on the horizontal axis; time on the vertical passing from top down.
On double-tracked lines we only show trains in one direction (buttons to select the direction), whereas for
single-tracked lines we show trains in both directions, because the train meets of both directions are crucial here.
Since the data doesn't say what lines are single-tracked, we'll have to let the user switch between 
"uni-directional" and "bi-directional" views and show a hint explaining that the latter is for single-track lines.

In the visualizations critical points are marked: places where the train interval (Zugfolgezeit) is smallest. A summary
beneath the visualization lists all the critical points below a given threshold and thus gives an impression of the line
capacity. (A lot of short critical points means the line is used over capacity, because a delay of one train would
affect one or more other trains.)

What the timetable of a line contains is in [../spec.md](../spec.md), "Notes on the Graphical Timetable".

Things to be designed:

- does it make sense to make a timetable for an entire day, so the user can scroll through the time axis? This would
  spare us the work of deciding which time to pick as a representative!
- it still leaves us the work of picking a representative day... unless we prepare the data in a way that the user can
  pick. But the date picker should show at least a color code for how many trips there are on the line compared to the
  median over all days.
