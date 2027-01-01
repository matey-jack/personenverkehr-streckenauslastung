# Frontend spec

The pages of the frontend. The aim and the architecture are in [../README.md](../README.md), the terms used
here in [../domain-model.md](../domain-model.md).

# Infrastructure viewer

An interactive map of the entire German railway infrastructure. Its purpose is to check the data, so it shows everything
that is in the data, including odd values.

Map:
- It is drawn from the coordinates of the operational points, without a background map. At the start, all of Germany is
  fitted into the window.
- The mouse wheel zooms around the mouse pointer, and so does pinching on a touchpad. Dragging pans the map. Buttons
  zoom in and out and fit all of Germany again.
- Each line section is a straight line between its two operational points. **Parallel line sections**, which connect the
  same two operational points, are drawn side by side.
- The style of a line section shows three properties at once, and a legend explains it:
  - color: the maximum speed, in the classes `SPEED_CLASSES`, with a separate color if it is unknown
  - width: one or two tracks
  - dashed: not electrified
- Stations, passenger stops, junctions, border points and technical changes are always drawn. Switches appear only from
  the zoom level `SWITCH_ZOOM` on.

Search:
- A search box with autocomplete finds operational points by their name and lines by their number. Choosing one moves
  the map there.

Details:
- Hovering over a line section shows a tooltip with the line number, the names of both operational points, the length,
  the maximum speed, the number of tracks and the electrification. Over any of several parallel line sections, the
  tooltip has these data for all of them.
- Hovering over an operational point shows a tooltip with its name and type.
- Clicking a line section opens a side panel with all attributes of this line section and its tracks, and highlights its
  entire line.

## Abstracted long-distance mode

This mode only shows stops, stations, and junctions where long-distance trips stop or where their paths diverge.
(It should filter rare trips the same way that's done in the route viewer.)

All intermediate stations are removed and "abstract lines" drawn between wherever a long-distance trip has its path. 
Add a switch for this with three options: "full", "long-distance only", and "switch automatically on zoom". 

Once we add regional routes to the viewer, we might create a partially abstracted network: wherever a displayed 
regional route passes, show the full data (except switches, they show/hide with their zoom level threshold). Everywhere 
else show the abstracted network. 

# Route viewer

Not built yet.

The new route view will overlay the routes on the infrastructure map. The network map is the same, no matter what set 
of routes is shown. There is one set of long-distance routes, defined as in the old version (see Git tag) of the app. 
And there will be many sets of regional routes, either somehow fixed, or created dynamically by selecting stations and 
then showing all the routes which pass there. All routes shown in the map will be listed in the sidebar, with grouping 
tabs as in the old long-distance view. We'll never show all long-distance routes, because those are just too many and 
overlapping names are very confusing.

Header:
 - Title "Germany Railway Network"
 - zoom and fit buttons, abstraction mode switch, search box.
 - elements to switch between "infrastructure details" and "routes"

When "routes" are selected, the infrastructure is simplified: no colors for speeds, no crossovers, no technical changes.
The legend is replaced by the sidebar with the route-list.

TODO: merge the two obsolete sections. Keeping all the common parts and write as open questions where they diverge or 
contradict the new data model.


## OBSOLETE Regional network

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
- A list of all shown routes in natural order of their names (RE3 before RE16), each with the end stations of all its
  main route spans. The names have suffixes that tell apart variants: routes of the same name that share a
  station. A vertical strip in front of each pair of end stations, as
  high as its text, shows which lines belong together. Clicking one highlights it, until it is clicked again, and dims
  the rest.
  - The first main route spans, up to `MAX_COLORED_SPANS`, each have a color of their own: their paths are drawn bold in it,
    and so are their strips in the list, as a legend. The other strips stay gray. The primary route span
    comes first, the others follow by trip days.
  - Where several of them share a line section, they are drawn side by side and less bold, in the same order along the
    whole route.
  - The paths of the other main route spans and the rest of the regular coverage are drawn thin, in the first color.

  Hovering over a route in the list, or reaching it with the keyboard, shows it in the graph and in the list as if it
  were highlighted by a click, until the mouse leaves it. Meanwhile, the route that was clicked keeps its frame in the
  list, and the graph shows its paths (or without any, its regular coverage) as a wide pale band behind the hovered
  route, so that both can be seen where they share a line section. Clicking ends the hovering, so that its effect is
  visible at once.

  For validation, a tooltip shows the agency of the route.

Behavior:
 - Only the first hub station of the graph is selected via the search box. Others are selected by clicking them on the 
   graph. (The rationale for this is organic growth of the graph, no accidentally adding remote stations.)
 - Clicking a selected hub station on the graph removes it again, like the button of its pill.
 - Any other hub station is drawn paler and can't be clicked if all routes with a main route span connected to it are shown
   already: it would add nothing.
 - Hovering over a line section shows a tooltip with the names of the routes that have a main route span passing there
   and, below a separator, of the other routes with this line section in their regular coverage. Names are listed once
   each; one that is on both sides of the separator is listed only above it.
 - **Selecting a route in the tooltip:** clicking the name of a shown route there does the same as clicking it in the
   list, and the list scrolls to it if it is out of sight. If several shown routes on the line section have the name, this
   selects the first one; the others are next to it in the list, where the user can choose between them. The names of other routes are paler and can't be clicked:
   routes are added only by selecting hub stations.
 - So that the mouse can reach a tooltip, it doesn't follow the mouse along a line section, and it stays for
   `LEAVE_DELAY` after the mouse has left. It stays as long as the mouse is over a tooltip with route names. Another line
   section or station under the mouse replaces it at once.
 - Clicking a line section keeps its tooltip for at least `STICK_TIME`. Until then, only clicking another line section
   replaces it. Clicking the background closes it, and so does everything that changes or moves the drawing.
 - Hovering over a station shows a tooltip with its name instead. Junctions and terminals have a larger area for this.

## OBSOLETE Long-distance network

It is shown like the regional one, except for this:

- There is no selection of hub stations, so the header has neither the search box nor the pills. All stations are drawn
  as the same circle, whatever their kind, and no station can be clicked.
- Instead, two radio buttons in the header choose what is shown: "Germany", which is the default, or "Entire network".
  - **Germany:** only the main route spans whose path has at least one line section with both ends in Germany are shown,
    and the shown routes are those with such a route span. The other route spans of these routes are missing in the list,
    in the graph and when the route is highlighted. The graph has only the line sections with at least one end in
    Germany, on the paths of these route spans or in the regular coverage of the shown routes. A route that crosses the
    border just ends at the first station abroad, without an arrow, also when it is highlighted. The list still has its
    real end stations. The tooltip of a line section names only shown routes. The European Sleeper is left out as a
    special case.
  - **Entire network:** all long-distance routes are shown, with all line sections that they use.
  - Changing it fits the drawing again. The highlighted route stays highlighted if it is still shown.
- The list is divided into the categories "InterCity", "ICE" and "Others", in this order and with a divider in between.
  Three tabs above the list have the same names and stay visible while it scrolls. Clicking one jumps to the start of
  its category. The selected tab is that of the category at the top of the visible part of the list, or the last one
  when the list is scrolled to its end.
- The list is denser: the name of a route is on the same line as the end stations of its first main route span, and the
  others are below that one. The font is smaller and the sidebar wider, so that most of them fit on one line.
- For the entire network, the list also has the few routes without a main route span, by their name only. Clicking one highlights its regular
  coverage, if it has any.
- **Selecting a route span:** each pair of end stations in the list can be clicked to select this route span, until it is
  clicked again. Clicking the name of a route highlights all of its route spans. If it has only one, that one is selected.
  Hovering over either shows the same as clicking it would.
  - Only the path of the selected route span is drawn bold, in the first color. The paths of the other route spans and
    the rest of the regular coverage are drawn thin.
  - Of the stations on its path, those where it stops are filled, those it passes are not. A stop is a station of the
    typical stop sequence. All other stations are dimmed.
  - Hovering over a line section or a passed station on its path highlights the whole hop, from the stop before to the
    next one. The tooltip names both stops, the stations passed in between and the travel time of the path, which is the
    sum of the median travel times of its line sections. It is shown in a bottom corner of the graph, so that it
    doesn't cover the hop.
  - Over a line section, the tooltip with the names of the routes is shown as well: above or below the hop if that is
    wider than high, else beside it.
  - Clicking a route in the tooltip of a line section selects its first main route span whose path uses this line
    section. If there is none, it selects the first one of the route, and for a route without any, it highlights the
    regular coverage.
- The routes of DB Fernverkehr that are named only by a number get "IC" or "ICE" in front of it, by their route type.
  Routes of other agencies whose names look like these get the acronym of their agency instead. The list leaves out "IC"
  and "ICE" in the first two categories, but the tooltip of a line section uses them, because it has no categories.

## Overly long routes

Some long-distance trains count as regional in the data. European Sleeper and WESTbahn stretched the Dresden map to 751
km. The pipeline now leaves out those we know, but just in case a new timetable has others, the frontend limits the
graph to the surroundings of the selected hub stations:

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

# Graphical timetable

NOTE: we might do both network graphs first (definitely the regional one) to judge data quality and improve it. Results 
from that might change the following spec.

What the timetable contains and how the passing times are estimated is in
[../timetable-output.md](../timetable-output.md). This is how it is presented.

Selection:
- The user chooses the start and end of the timetable by selecting a main route span.
- If its trips take more than three hours, we stop at the last junction that fits in the three-hour window and add UI for
  paging. This should then advance by approximately 90 minutes, by starting the display with the last junction of the
  route span's first 90 minutes.

Diagram:
- Standard German timetable pattern: stations on the horizontal axis; time on the vertical passing from top down.
- The shape of the graph of a train shows at which stations it stops.
- Green graphs for RB, RSB, and S-Bahn trains; red graphs for RE and IRE trains; black graphs for others.
- Each graph is labeled with the short name of the route.
- Trips that branch on or off the line are drawn starting from the station where they first or last stop on that line,
  labeled with an arrow and the trip's destination in that direction.

Directions:
- On double-tracked lines we only show trains in one direction (buttons to select the direction), whereas for
  single-tracked lines we show trains in both directions, because the train meets of both directions are crucial here.
- Since the data doesn't say what lines are single-tracked, we'll have to let the user switch between "uni-directional"
  and "bi-directional" views and show a hint explaining that the latter is for single-track lines.

Critical points are marked in the diagram. A summary beneath it lists all of them below a given threshold.

Things to be designed:

- does it make sense to make a timetable for an entire day, so the user can scroll through the time axis? This would
  spare us the work of deciding which time to pick as a representative!
- it still leaves us the work of picking a representative day... unless we prepare the data in a way that the user can
  pick. But the date picker should show at least a color code for how many trips there are on the line compared to the
  median over all days.
