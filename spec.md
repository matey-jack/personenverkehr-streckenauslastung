The parts of the project have specs of their own: [pipeline/spec.md](pipeline/spec.md) and
[web/spec.md](web/spec.md). This one has what concerns both: the aim, the architecture and the terms.

Aim of the project: estimate the operational timetables of railway lines and stations from the published timetable.
Then use this data to visualize the timetable and estimate capacity usage.
Caveat: most lines also carry freight trains which cannot be estimated from the published timetables.
But the operational timetables might show gaps that hint at scheduled paths for freight trains.

For the purpose of this app, the difference between the published and operational timetable is that the operational one
has the passing times of all trains, even the ones that don't stop in a station. Estimating those needs two steps:

- knowing which path a train takes. We build a simplified data model of the rail network to do this.
- estimating the passing times at the intermediate stations using a simplified physical model of trains: first using
  acceleration/deceleration and max speeds of stopping trains to estimate distances between stops; then using the
  acc/dec and max speeds of the fast train with those distances to get the passing times. Both calculations also need to
  include buffer times that need to be estimated or assumed with pre-defined constants.

The estimations of the physical train parameters and buffer times need to be fitted to match the published timetable.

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

# Data Model and Term Definitions

## Infrastructure terms

- A **station** is a node in the network where at least one trip stops.
- A **line** is a physical connection between two junctions or terminals with optionally some stops in between.
- A **line section** is the part of a line atomically connecting two stations with no intermediate stations.
- A **junction** is a node in the network that connects to at least three line sections.
- A **terminal** is a node that connects only to one line section.
- A **station** is a **junction station** when it is also a **junction**.
- A station that is neither a terminal nor a junction is called a **stopping station** or, if there is no confusion
  with the homonymous timetable term, simply a **stop**.

Note that the definitions of line section and junction are circular, which is why it is non-trivial to reconstruct the
infrastructure data from the GTFS trips. Also note that if two lines would connect in a single station, that station 
would not be a junction, but a stopping station, and the two lines would be just one.

(Our internal model of lines differs from the numbering of railway lines in that our lines always end at junctions or
junction stations. Whereas official railway line numbers usually have the main line keeping its number on both sides
of the junction and only the branch line having a different number. We are approximating this instead by basing
operational timetables on paths, not lines. The timetable shows all trains for each line that is part of the path.)

## Timetable terms

Route and trip are defined as in GTFS:

- A **trip** is a sequence of stations with times. It represents a train running once per day for a number of days
  specified by its calendar properties.
- A **trip day** is one day on which a trip runs according to its calendar. Counting trip days weights each trip by
  the number of days it runs.
- A **stop** is the fact that the trip stops at a station.
- A **path** is the sequence of line sections a trip is passing between its end points, or equivalently the sequence
  of stations. The sequence of junctions alone is not always enough, because there can be two different lines between
  the same two junctions.
- A **route** is a collection of related trips. Ideally a route would have all trips with the same stopping part, set
  apart by an hourly rhythm or an integer fraction of an hour (30 mins, 20 mins, 15 min, 10 mins, etc). In practice,
  routes contain many odd trips, especially in the early or late hours of the day when trips are cut short. This
  includes serving only part of a route, prolonging the route, or serving more or fewer intermediate stops.
- The **total coverage** of a route is all line sections used by any of its trips. Its **regular coverage** is all line
  sections that its trips use on the same weekday in at least 5 of the 7 weeks of our data. This doesn't have to be the
  same trip each week, because the data often splits one train into several trips that run on a few days each.

A **long-distance route** has a route type from 101 to 103, or its agency is one of `longDistanceAgencies` in the
pipeline: agencies whose long-distance trains have a regional route type in the data. Reports call their
type "Other Long Distance".

In order to visualize routes and use them as part of timetables, we group their trips by their end points:

- A **route span** is the set of all trips of a route with the same two end points, in either direction.
- A **regular route span** is a route span with at least one trip on the same weekday in at least 5 of the 7 weeks. As
  for the regular coverage, this doesn't have to be the same trip each week.
- The **primary route span** of a route is its regular route span with the most trip days. If the route has no regular
  route span, it is the route span with the most trip days.
- The **main route spans** of a route are its primary route span and all its route spans with at least 8 trips on the same
  weekday in at least 5 of the 7 weeks, counting both directions together. For long-distance routes,
  4 trips are enough (provisional).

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

see [pipeline/spec.md](pipeline/spec.md). Some basic concepts are repeated here. 

An "ambiguous hop" in a trip is one that could define a separate line section or simply skip stops while running 
on a sequence of line sections defined by other trips, because its travel time doesn't clearly differ from the trips 
with intermediate stops. If the travel time clearly differs, a heuristic will add the direct line section 
automatically. (This could still be overwritten, see data-format-for-hop-disambiguation.md.)
If an ambiguous hop is erroneously added to the network graph as a line section, we call it a "ghost section".
If the ambiguous hop is an actual line section, we call that a "parallel line section". 

## Fine-tuning with added information

For regional trains, the work is mostly filtering the hops down to line sections. Most of this is automatic, but we 
might need to add some data files to manually resolve edge cases. 

For long-distance trains, we will have more parallel line sections, that is an actual line segment A to B which 
exists in the network graph in addition to another line A to B with intermediate stops. (In the regional network this 
is rare, mostly happening when regional trains use high-speed routes.) Anyway, this won't be new for long-distance 
trains, but what is new are two other things:
 - the need to manually add junctions where lines meet without any station there (aka no trip ever stopping there). 
   See todo.md. Move this here, once implemented.
 - the need to manually specify a path for a trip that has a large hop whose travel time could fit several paths to the 
   network graph. (Actually this will apply to a group of trips of a route that make the same hop). We have not yet 
   specified the data format for this. As above, the network-generation algorithm should output a template of this to 
   fill out. TODO: we need a new term for a hop that is ambigous, because it can resolve to several paths along 
   existing line sections that would all roughly accomodate its travel time. (And we should base the travel-time 
   comparison on trains of the same type, at least sub-urban vs regional vs long-distance.)

### Data format for manually resolving ambiguous hops

TODO: specify the data format for this and how the network-derivation algorithm could create a template file where only
the decision "parallel line section or not" needs to be added. (Or maybe a third option "exclude the trips which use
this, because they are weird".)

### Data format for manually added junctions

In the GTFS-derived data, lines always branch off at stations, which is an acceptable approximation for regional lines
where the distance from the station to the actual physical junction is not large. On long-distance lines this causes
large inaccuracies, because the distances and thus errors are so much bigger.

Since all line segments in our derived network originate from a hop in the GTFS timetable, all junctions that we add
will replace at least two hop-based line segments with at least one junction and three new segments. For example, hops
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

### Data format for pathing very long hops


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
  labeled with an arrow and the route's terminal in that direction.
- while the route defines the scope in the space-dimension, the time-dimension will use the exact data of trips
  of this route and others that use the line.
- the first only needs to work for single- and double-tracked lines. We'll allow-list selectable routes manually at
  first. For now, the trips of the S-Bahn in Berlin and Hamburg are left out entirely: they run on tracks of their
  own beside the main lines.
