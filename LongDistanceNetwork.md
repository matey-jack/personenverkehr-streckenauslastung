# Long-distance network

The plan for bringing the long-distance trains into the network. So far, there is only a report on their stations, see
[GtfsData.md](GtfsData.md), "Long-distance stations".

TODO: these sections come from four places and overlap. Merge them, see [Todo.md](Todo.md), "Documentation". Until then,
"The abstract network" is the newest and supersedes the others.

## The abstract network

The purpose of this feature is two-fold:
 - in the immediate term it allows to see the long-distance network without doing the work of pathing it down to the
   smallest line sections.
 - later it will be a first step in integrating long-distance routes and lines into the full network of all routes and
   lines. I hypothesize that doing this integration as a two step-process makes it easier to debug, because the result
   of the first step is very easy to audit.

What it does: basically build a network graph very similar to the regional one, using the same algorithms and
visualization rules. Only the meaning of the data is different. A line section in the long-distance graph can correspond
to an actual direct line section in the full network graph, but it could also correspond to (part of) a line of the full
graph, because it maps to a line with regional stops that all long-distance trains skip. This is why we call the lines
and line sections of the long-distance graph **abstract lines** and **abstract line sections.**

decisions already taken:
 - Input are all long-distance lines as determined by the RouteType class.
 - The output should be separate files (from the regional network job) both for the warning CSVs and the json output.
   Probably same filenames in a different folder.
 - Manual decisions come from the same input files as the regional network. The reason for this is that some routes can
   change from regional to InterCity between timetable years, and we want to keep the pathing decisions for both.
    * TODO: check if this can lead to ambiguities.
 - We can already integrate the data input for junctions and use it for line sections that have no intermediate regional
   stops. (Maybe we can also extend it to "import" or map some selected regional-only stations into the long-distance
   network when those stations are junctions for long-distance trains. That would be great!)
 - The frontend should be able to use almost the same implementation as for the regional network graph.

Frontend spec:
 - The long-distance graph has no selection of included hubs or routes; it always shows the entire network. Stations
   have no on-click action.
 - A new top-left burger menu switches between the regional and long-distance networks. (A future version could also
   offer jumping from any station in the long-distance graph to a regional graph with all the lines stopping at that
   station.)

decisions to take:
 - Define the algorithm to map abstract line sections onto the full network. Can the same pathing-decisions file format
   be used?

## Earlier ideas on deriving it

Most parts of the rail network observe the rule "all direct trains between two stops A and B take the same path, only
with different stops". And for many of the remaining cases, the two alternative paths can be disambiguated by mentioning
an intermediate station on one of the possible alternative paths. (If the trip doesn't stop there, mention the station
in parentheses or explicitly "non-stop via X".) There are only very few direct high-speed lines with no intermediate
stop, and we can refer to those by saying "via NBS".

Filtering of edge cases:
 - We include every hop by a 101 or 102 type route that has a minimal number of daily trips for a minimum number of days
   in the timetable period. (My suggestion: at least 3 days per number of months in the timetable period that have at
   least 6 trips each.)

### Derive the abstract network of long-distance stations only

TODO: before implementing this, check if it actually makes sense given the code that we already have and the experience
of using it.

This uses a similar algorithm as for the regional network: fill in stations between hops using other trips. But we use
trips of long-distance trains only. Unlike the regional network, trains will often have alternate paths through the
network, which is why the travel times become important here: There might be a path A-B-C-D and additionally another
path A-D which is another direct line section with no intermediate stations. (There might be junctions, but we can't
derive them from the data.)

Even on this level, routing might not have an obvious solution. We need to find the edge cases, manually resolve them,
and commit the resolutions as data files (see [NetworkDerivation.md](NetworkDerivation.md), "Manual decisions").

As in the regional network, whether a hop gets a line section and which path a trip takes are separate decisions. Very
long hops usually need no line section of their own, but have several possible paths. (So we need to save which one is
taken.)

### Map the abstract network to the regional one

We take abstract line sections and map them to lines (or paths of lines) of the regional network.

Again, this is driven by the travel-time heuristic, this time with an added bonus for long-distance trains which have a
higher top speed in addition to having fewer stops. An abstract line section that fits no path through the regional
network becomes a new line section there.

## Manually added junctions

This section describes an optimization to make the network graph more accurate. It replaces the automatically derived
line sections with more precise ones, which matters in the timetables when direct hops partially run over existing
lines.

In the GTFS-derived data, lines always branch off at stations, which is an acceptable approximation for regional lines
where the distance from the station to the actual physical junction is not large. On long-distance lines this causes
large inaccuracies, because the distances and thus errors are so much bigger.

Since all line sections in our derived network originate from a hop in the GTFS timetable, all junctions that we add
will replace at least two hop-based line sections with at least one junction and three new ones. For example, hops
Leipzig–Erfurt and Halle–Erfurt are replaced with the new junction Planena and the sections Halle–Planena,
Leipzig–Planena, and Planena–Erfurt.

All new sections inserted this way need a length property, since we don't have travel time information to estimate the
position of the junction. In the general case, there can be more hops that are replaced together by several junctions,
including existing stations, and more than two sections. The Mannheim-Stuttgart line is a good example of this.

An important case is also that a hop like Aschaffenburg to Würzburg or Karlsruhe to Mannheim is replaced by turning an
existing station on a regional line into a junction and connecting it with a new junction on a "direct line". This
allows the pathing algorithm to use the combination of regional and direct line instead of having to guess whether the
hop defines its own line section or not.

Data format:
- a separate json5 file for each subnetwork which includes the following parts.
- declaration of GTFS stations to connect to: station ID plus a short name to be used in the remainder of the file.
- declaration of new junctions: a name and geo-coordinates. The name must be globally unique among junctions (across all
  the json5 files), so that the program can use `Abzweig $name` as an ID that will automatically be different from any
  station names.
- list of hops that are to be replaced or re-routed via the new junctions. This data will also be accessed by the
  network-derivation algorithm, automatically taking the hint that this hop is to be routed via the declared subnetwork.
- finally list of new sections with their length in km.

## Earlier ideas on showing it

This section might not be up to date, but has some useful notes.

Everything here is clipped at the border with only a select few foreign stations to be included: Basel Bad, Basel SBB,
Salzburg. All other eligible long-distance trains are capped at the border with an arrow and labeled there with the
final destination without showing that on the map. (And there will later be no operational graph timetables on the
foreign sections.)

We can build a test page from this which shows the list of all long-distance routes in a sidebar and an SVG of the
network on the main page. Use the station coordinates to place stations in the SVG. Show only one station by city and
label it with only the name of the city. When a route is selected and shown on the map, show the actual names of the
stations in each city, but only one per city, preferring Hbf if there are more than one. When that doesn't break all
ties, I'll give override rules later. Lines of the map can be visually differentiated between mixed line (with regional
traffic, this actually includes some high-speed lines, so we don't need to manually add those), pure high-speed line (no
regional stops), and yet unclassified "large" hops of "Sprinter" type trains.

On the sidebar, include a filter asking for a minimal number of trips on a minimal number of days. This way we can start
from the major routes and dial it up over time.

The first step needs to be a filtering of all long-distance stations to be in scope and a grouping of stations from the
GTFS data into logical stations, manually giving priority to several stations in the same city. From that we'll cap all
the trips to just those stations and only signal further intermediate stops symbolically and further stops past the last
in-scope station with a labeled arrow. This should reduce the manual work and also make the diagrams more legible. And
the number of different trips by route should be reduced.
