The parts of the project have specs of their own: [pipeline/spec.md](pipeline/spec.md) and
[web/spec.md](web/spec.md). This one has what concerns both: the aim and the architecture. The terms are defined in
[Domain.md](Domain.md).

Aim of the project: show graphical timetables of railway lines with all passenger trains that run there. For this, we
estimate the operational timetables from the published one. Later, they also allow to estimate the capacity usage.
Caveat: most lines also carry freight trains which cannot be estimated from the published timetables.
But the operational timetables might show gaps that hint at scheduled paths for freight trains.

For the purpose of this app, the difference between the published and operational timetable is that the operational one
has the passing times of all trains, even the ones that don't stop in a station. Estimating those needs two steps:

- knowing which path a train takes. We build a simplified data model of the rail network to do this.
- estimating the passing times at the intermediate stations. The first version simply splits the travel time between two
  stops in proportion to the median travel times of the line sections in between. Where this is not good enough, we add
  a simplified physical model of trains step by step: first using
  acceleration/deceleration and max speeds of stopping trains to estimate distances between stops; then using the
  acc/dec and max speeds of the fast train with those distances to get the passing times. Both calculations also need to
  include buffer times that need to be estimated or assumed with pre-defined constants.

Once we have that model, the estimations of the physical train parameters and buffer times need to be fitted to match
the published timetable.

For selected lines, exact distance and max speed information can be given and will replace the estimated distances.
It will also make our estimates of train properties more accurate by fitting against this data.

# Inputs

The basic input data is a GTFS data set for all of Germany. We discard all transit modes that are not heavy rail.

Other inputs can be given optionally:

- hints for the path of trains that are not obvious from the timetable
- max speeds and acceleration/deceleration for specific trains (by type and line)
- exact distance and max speed information between stations of specific lines

All of those are given in text files whose format we need to define.

# Program architecture

We follow an incremental approach using a lot of separately running programs (all accessing the same data model).

The first set of programs visualizes the input data in different ways, so we can verify small cleanups, like
station-groupings or name fixes.

The second set derives the infrastructure data and again visualizes it for verification.
Later this will also allow us to incorporate and edit any manual additions to infrastructure and train pathing.
Network diagrams are already a nice intermediate result to explore and enjoy.

And the final set creates the actual timetables that we are after.

These programs are the steps of the pipeline (`pipeline/`). Their visualizations for verification are HTML reports;
the visualizations for exploring the results are the pages of the frontend (`web/`), which reads the data files the
pipeline writes.

# Details of routes and route spans

The terms are defined in [Domain.md](Domain.md), "Timetable terms". These are the exact rules.

- Ideally a route would have all trips with the same stops, set apart by an hourly rhythm or an integer fraction
  of an hour (30 mins, 20 mins, 15 min, 10 mins, etc). In practice, routes contain many odd trips, especially in the
  early or late hours of the day when trips are cut short. This includes serving only part of a route, prolonging the
  route, or serving more or fewer intermediate stops.
- **Regular** means having trips on the same weekday in at least `REGULAR_WEEKS` of the 7 weeks of our data. All trips
  of the route span count, or all trips of the route that use the line section. They may differ from week to week in
  time and stops, and also in ID, because the data often splits one train into several trips that run on a few days
  each.
- A **long-distance route** has one of the `longDistanceRouteTypes`, or its agency is one of `longDistanceAgencies`:
  agencies whose long-distance trains have a regional route type in the data. Reports call their type "Other Long
  Distance".
- A **regional route** has one of the `regionalRouteTypes` and is no long-distance route. The regional network leaves
  out some of them, see [pipeline/spec.md](pipeline/spec.md), "Derivation from regional train data only".
- The **primary route span** of a route is its regular route span with the most trip days. If the route has no regular
  route span, it is the route span with the most trip days.
- The **main route spans** are the primary one and all route spans with at least `MIN_MAIN_TRIPS` trips on the same
  weekday in `REGULAR_WEEKS` weeks, counting both directions together. For long-distance routes,
  `MIN_MAIN_TRIPS_LONG_DISTANCE` are enough (provisional).

The number of routes by how many main route spans they have (all rail routes, from
[route_spans.csv](pipeline/data/reports/route_spans.csv) of 2026-12-28):

| Main route spans | 1 | 2 | 3 | 4 | 5 | 6 | 7 | Total |
|---|---|---|---|---|---|---|---|---|
| Long-distance routes | 109 | 21 | 5 | 3 | 0 | 0 | 0 | 138 |
| Other routes | 662 | 215 | 68 | 30 | 11 | 4 | 1 | 991 |
| All routes | 771 | 236 | 73 | 33 | 11 | 4 | 1 | 1129 |

The intermediate stops of the trips of a route span as well as their travel times might be different, so the route span
only carries statistics on them: min, median, and max for each, counted in trip days.

Route spans have no names of their own: the route spans of a route are told apart by naming their end points.

Different routes often have the same short name. They are **variants** of each other if the stations where any of their
trips stop intersect. This extends transitively: two routes are also variants if a chain of variants connects them.
Variants are named with a suffix in the order of their trip days: "a", "b", "c", and so on (or "-1", "-2", … when the short
name already ends with a letter). Routes of the same short name that are no variants of each other are in different regions.
Each group of variants is numbered on its own, and a route without variants has no suffix.

The **typical stop sequence** of a route span is the most frequent sequence of stops between its two ends, counted in
trip days over all trips of its route that stop at both ends, each cut down to the part between them. So it counts
longer trips as well, but not shorter ones. The stations of a route span are those of its typical stop sequence.

While a trip has a direction, we consider routes to be directionless. We normalize the main route spans of a route so that
their directions are consistent: the primary one starts at the end with the alphabetically earlier station name, and the
others have their common stations in the same order. If two of them have fewer than two stations in common, the other
trips of the route can link them. Route spans that nothing links to the primary one are normalized on their own in the same
way, starting from the one with the most trip days. (When displaying them to the user we might
normalize in a different way, for example putting the current station first, when showing all routes starting or ending
at specific station. In user-facing communication we also sometimes just use "route" when displaying the
information of a main route span.)

# Building the network graph from the timetable data

see [pipeline/spec.md](pipeline/spec.md)

Network building has two parts, which are decided independently (see [Domain.md](Domain.md), "The process"):

 1. **Network derivation:** deriving the lines and junctions. This is especially tricky when there could be parallel
    lines between two junctions. A hop becomes a line section if at least one eligible trip group needs it, or because
    of a manual decision.
 2. **Trip pathing:** finding the paths of the trips along these lines. This is trivial for trips that stop everywhere.
    Those that don't may have several parallel paths to choose from.

Both can be ambiguous:

 - "ambiguous line section" when a hop's travel time doesn't clearly suggest if it goes via a line section of its own or
   an existing line with intermediate stops.
 - "ambiguous pathing" when several paths through the network fit a hop's travel time. (One of them could be the line
   section of the hop itself.)

Trip pathing is very important for long-distance trains, because they can have huge hops with many eligible paths.
For regional trains, there is much less ambiguity.

### Data format for manually resolving ambiguous line sections

see [feature-ambiguous-line-section.md](feature-ambiguous-line-section.md)

### Data format for pathing long hops (ambiguous pathing)

see [feature-manual-pathing.md](feature-manual-pathing.md)

### Warnings about doubtful results

All warnings of the network derivation, and which of them the two input files above can resolve, are in
[network-warnings.md](network-warnings.md).

### Data format for manually added junctions

This section describes an optimization to make the network graph more accurate that is not mentioned above. 
It replaces the automatically derived line sections with more precise ones, which matters in the timetables when direct 
hops partially run over existing lines.

In the GTFS-derived data, lines always branch off at stations, which is an acceptable approximation for regional lines
where the distance from the station to the actual physical junction is not large. On long-distance lines this causes
large inaccuracies, because the distances and thus errors are so much bigger.

Since all line sections in our derived network originate from a hop in the GTFS timetable, all junctions that we add
will replace at least two hop-based line sections with at least one junction and three new ones. For example, hops
Leipzig–Erfurt and Halle–Erfurt are replaced with the new junction Planena and the sections Halle–Planena,
Leipzig–Planena, and Planena–Erfurt. 

All new sections inserted this way need a length property, since we don't have
travel time information to estimate the position of the junction. In the general case, there can be more hops that are
replaced together by several junctions, including existing stations, and more than two sections. The Mannheim-Stuttgart
line is a good example of this. 

An important case is also that a hop like Aschaffenburg to Würzburg or Karlsruhe to
Mannheim is replaced by turning an existing station on a regional line into a junction and connecting it with a new
junction on a "direct line". This allows the pathing algorithm to use the combination of regional and direct line
instead of having to guess whether the hop defines its own line section or not.

Data format:
- a separate json5 file for each subnetwork which includes the following parts.
- declaration of GTFS stations to connect to: station ID plus a short name to be used in the remainder of the file.
- declaration of new junctions: a name and geo-coordinates. The name must be globally unique among junctions (across 
  all the json5 files), so that the program can use `Abzweig $name` as an ID that will automatically be different from 
  any station names. 
- list of hops that are to be replaced or re-routed via the new junctions. This data will also be accessed by the
  network-derivation algorithm, automatically taking the hint that this hop is to be routed via the declared subnetwork.
- finally list of new sections with their length in km.

# Notes on the Graphical Timetable

(Für die deutschen Leser: 'line' ist eine Strecke, nicht eine Linie. Letztere heißen 'route' im GTFS.)

TODO: merge with the matching section of web/spec.md or redistribute information from both, so the fundamental stuff is 
here and the presentation details are there.

Graphical Timetable:

- the scope is one main route span, between its two end stations.
- the timetable includes all other routes running on those lines or parts of them.
- for now, we start with routes that don't share track with long-distance trains, so there is much less guessing about
  the behavior of trains between stops.
- the shape of the time-position diagram shows which stations a train stops at.
- use green graphs for RB, RSB, and S-Bahn trains; red graphs for RE and IRE trains; black graphs for others.
- label each graph with the route_short_name.
- routes that branch on or off the line are drawn starting from the station they first or last stop on that line,
  labeled with an arrow and the trip's destination in that direction.
- while the route defines the scope in the space-dimension, the time-dimension will use the exact data of trips
  of this route and others that use the line.
- the first only needs to work for single- and double-tracked lines. We'll allow-list selectable routes manually at
  first. For now, the trips of the S-Bahn in Berlin and Hamburg are left out entirely: they run on tracks of their
  own beside the main lines.
