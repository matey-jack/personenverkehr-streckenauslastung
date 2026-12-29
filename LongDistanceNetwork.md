# Long-distance network

The plan for bringing the long-distance trains into the network. So far, there is only a report on their stations, see
[GtfsData.md](GtfsData.md), "Long-distance stations".

It has two steps: first derive an abstract network from the long-distance trips only, then map it to the full network.
Manually added junctions make both more accurate.

I want to validate the abstract network before implementing the merge; thus the first version will not merge with the 
regional network. But it needs to be made to support this later.

## The abstract network

The purpose of this feature is two-fold:

- In the immediate term, it allows to see the long-distance network without doing the work of pathing it down to the
  smallest line sections.
- Later, it will be a first step in integrating long-distance routes and lines into the full network of all routes and
  lines. I hypothesize that doing this integration as a two-step process makes it easier to debug, because the result of
  the first step is very easy to audit.

What it does: basically build a network graph very similar to the regional one, using the same algorithms and
visualization rules. Only the meaning of the data is different. A line section in the long-distance graph can correspond
to an actual direct line section in the full network graph, but it could also correspond to (part of) a line of the full
graph, because it maps to a line with regional stops that all long-distance trains skip. This is why we call the lines
and line sections of the long-distance graph **abstract lines** and **abstract line sections**.

### Deriving it

TODO: before implementing this, check if it actually makes sense given the code that we already have and the experience
of using it.

- The input are the trips of all long-distance routes, as determined by the `RouteType` class.
- As in the regional network, whether a hop gets a line section and which path a trip takes are separate decisions.
  Trains will often have alternative paths through the network, so the travel times are important here: there might be a
  path A-B-C-D and additionally a direct line section A-D with no stations in between. (There might be junctions, but we
  can't derive them from the data.) Very long hops usually need no line section of their own, but have several possible
  paths, so we need to save which one is taken.
- Manual decisions come from the same input files as those of the regional network (see
  [NetworkDerivation.md](NetworkDerivation.md), "Manual decisions"). The reason for this is that some routes can change
  from regional to InterCity between timetable years, and we want to keep the pathing decisions for both.
  - TODO: check if this can lead to ambiguities.
  - we probably need some way for the regional and long-distance network-derivators to coordinate themselves, so that 
    they don't emit warnings for manual decision input that is processed by the other.
- The output is separate from that of the regional network, both the reports with the warnings and the JSON files.
  Probably the same file names in a different folder.
- We can already integrate the input data for junctions (see "Manually added junctions") and use it for line sections
  that have no regional stops in between. (Maybe we can also extend it to "import" or map some selected regional-only
  stations into the long-distance network when those stations are junctions for long-distance trains. That would be
  great!)

### Showing it

- The frontend should be able to use almost the same implementation as for the regional network graph.
- A new top-left burger menu switches between the regional and the long-distance network. (A future version could also
  offer jumping from any station in the long-distance graph to a regional graph with all the routes stopping at that
  station.)
- There is no selection of hub stations: without a filter, the graph shows the entire network. Stations have no on-click
  action.
- Each station is shown, as in the regional network, also if there are several in the same city.
- A sidebar lists all long-distance routes. Clicking one highlights it.
- The sidebar has a filter for the routes shown, asking for a minimal number of trips on a minimal number of days. This
  way, we can start from the major routes and dial it up over time.

Optional feature that could be one after the merging of the networks:
- Lines could be visually differentiated between mixed lines (with regional traffic), and pure high-speed lines (no 
  regional stops). But the reality is complicated: some high-speed lines are almost pure and carry little regional 
  traffic which is itself high-speed, while some very mixed lines have a lot of regional stops and still long-distance 
  trains at 200 or even 230 km/h.

### Open questions

- **Which hops are too rare to become a line section?** Two options:
  - the 10-date rule, as in the regional network.
  - a stricter one: only hops with a minimal number of trips per day on a minimal number of days. (First suggestion: at
    least 6 trips each on at least 3 days per month of the timetable period.)

  Ideally, this could be switched in the frontend, or be unified with the filter in the sidebar, which could then have
  several criteria on regularity or minimal trip days. To be designed: the pipeline decides what becomes a line section,
  so it has to write what the frontend needs for this.

- **What to do with the network abroad?** Two options:
  - show all of it.
  - clip it at the border, with only a select few foreign stations included: Basel Bad, Basel SBB, Salzburg. The trips
    are cut at the last station in scope, with an arrow labeled with the final destination. This makes the graph more
    legible and reduces the manual work.

  In any case, there will later be no graphical timetables for the foreign lines.

## Mapping it to the full network

We take abstract line sections and map them to lines (or paths of several lines) of the regional network.

Again, this is driven by the travel-time heuristic, this time with an added bonus for long-distance trains, which have a
higher top speed in addition to having fewer stops. An abstract line section that fits no path through the regional
network becomes a new line section there.

Most parts of the rail network observe the rule "all direct trains between two stops A and B take the same path, only
with different stops". And for many of the remaining cases, the possible paths can be told apart by naming a station on
one of them. (If the trip doesn't stop there, name the station in parentheses or explicitly "non-stop via X".) There are
only very few direct high-speed lines with no station in between, and we can refer to those by saying "via NBS".

Open questions:

- Define the algorithm for this mapping.
- Can the same file format as for the manual decisions about pathing be used?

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
