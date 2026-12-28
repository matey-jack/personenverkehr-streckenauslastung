# Pipeline spec

How the pipeline derives the data of this project. The aim, the architecture and the terms used here are in
[../spec.md](../spec.md).

# Basic data filtering

We filter all routes by the route_type, keeping only types 100 to 199, see
[Extended GTFS Route Types.md](Extended%20GTFS%20Route%20Types.md).
We then filter all trips, keeping only ones relating to the retained route_ids.
And then similarly filter stop_times, stops, and so on.

Fun fact: I really had to run this only one time. Thereafter, I worked from the filtered data only.

# Data pre-processing

The filtered data in `data/rail` is still the raw GTFS data, plus the columns described in [ReadMe.md](ReadMe.md), "Running". 
Every step of the pipeline applies the following rules when loading it, so everything written for users (the HTML 
reports and the data files of the frontend) agrees on stations, names and days. The rules are implemented once, in 
`Preprocessing.kt`, which also has the lists of fixes. The reasons for the fixes are in [gtfs_findings.md](gtfs_findings.md). 
(Exception: `routeCounts` shows the route names as they are in the data.)

- **Stations:** each stop is mapped to its station. That is its parent station or, if it has none, the stop itself, 
  reduced to the station part of the ID: the first three components of IDs like `de:13076:4782:1:1`. 
  Then the duplicate IDs of a station are joined (`stationParts`).
- **Station names:** the name of a station is that of its own stop or, if the data has none, the alphabetically first 
  name of its parts. An "S " or "S+U " in front is removed, and "Hauptbahnhof" is shortened to "Hbf". A few names are
  replaced entirely (`stationNameFixes`).
- **Station coordinates:** those of the station's own stop or, if the data has none, the mean of its parts.
- **Stops:** several stops of a trip in a row at the same station are one stop, from the first arrival to the last
  departure.
- **Route names:** a few short names are replaced (`routeNameFixes`). Then the variants of a route get their suffixes (see
  [../spec.md](../spec.md), "Timetable terms"). These are computed from all rail routes in every step, so that a regional
  route has the same suffix whether or not the step loads the other routes. The reports of `tripGroups`, `specialRoutes` and
  `longDistanceStations` show the short names without suffixes.
- **Days:** the days of a trip are those of its weekly pattern (`calendar`), without the removed and with the added
  dates (`calendar_dates`). Trips that run on no day are ignored, except in the reports of `tripGroups`.
- **Route types:** the long-distance routes known only by their agency (see [../spec.md](../spec.md), "Timetable terms")
  get a type of their own, "Other Long Distance", but keep their `route_type` code. This and the types and agencies of
  the regional network are defined in `RouteTypes.kt`.

Which main route spans are shown is also decided in one place, for the hub stations page and the frontend alike 
(`listedSpans` in `Routes.kt`): of those with the same route short name, route type and ends, only the one with the 
most trip days. The data often has the same trains in several routes. Their suffixes are not compared, and a route left out
keeps its suffix, so a letter can be missing in the lists. In the data of the frontend, a route left out this
way keeps its regular coverage.

The regional network leaves out some more trips, see "Derivation from regional train data only".

# Heuristics to derive infrastructure data from timetable information

- A **hop** is a trip segment with exactly two stops, usually referred to as A and B.
- A **hop chain** is a trip segment with more than two stops.

Note that from a single trip or even from all the trips of a single route, we won't know if a hop actually corresponds
to a line section. All our network derivations are based on one simple principle: we assume that a hop from a 
(sufficiently regular) trip is a line section if there is no trip with similar travel time between the hop's ends 
having some intermediate stops. This means that we can get the set of all line sections simply by filtering down the 
set of all hops of eligible trips.  

All the derivations that follow start from the pre-processed data, see "Data pre-processing".

## Derivation from regional train data only

One of the basic tasks of the data derivation is to determine whether a hop corresponds to a line section or not.
Sometimes only a train in the very early or late hours stops at all stations and thus testifies to their order, which 
is why (unlike for the long-distance part) we include trips that have a unique stopping pattern, as long as they run on 
sufficiently many days. 

Pragmatic definitions: 
 - Regional routes are route_type 106 and 109, except the S-Bahn Berlin and Hamburg, because those have so many stops 
   they crowd out the graph. (Also they mostly have their own tracks, thus don't interfere with other rail services.) 
 - Some long-distance trains and one museum railway's specials also have a regional route type. They are left out by a
   list of agencies, `agenciesNotRegional` in `RouteTypes.kt`, which includes all `longDistanceAgencies`. As a safeguard for a new timetable, the `network` step fails
   without writing anything if any other regional trip is longer than `MAX_REGIONAL_TRIP_KM`, summing up the distances
   between its stops as the crow flies.
 - The trains of Ceske Drahy are left out as well (`foreignAgencies`), to focus on the German part of the network. Trains
   of German agencies are kept on their whole way, also abroad.
 - Stopping sequences that occur only in a single trip are to be included as valuable (usually off-hours) input data.
 - But a hop can only become a line section if at least one of the trips making it has a weekly pattern, or if these trips
   together run on at least 10 (configurable) dates. This **10-date rule** removes extreme cases and clutter. It counts
   the trips of all routes together, because Delfi publishes many regular trips as lists of a few dates each.
 - The trips themselves stay complete. Only a hop chain that contains a hop left out by this rule is ignored: it would
   replace a hop with line sections that don't exist in the network.
 - The 10-date rule is deliberately weaker than the rule for regular coverage (see [../spec.md](../spec.md), "Timetable
   terms"): a line that is closed for construction in most weeks of our data still exists. Requiring 5 of the 7 weeks
   would remove about 180 line sections, most of them real.
 - The 10-date rule does not apply to route spans: they are computed from all trips of their route, as everywhere.
 - Trips without an arrival or departure time at some stop are left out, so every hop and hop chain has a travel time.

Heuristics:

- Start by collecting all hops of regional train trips and note how many trip-days are having that hop and the median 
  travel time for the hop. 
- A hop of a regional train is not a line section if there is another trip (of any route) which has a hop chain between
  the hop's end points and the travel times are consistent: the median travel time of the hop chain is at most that of the
  hop times a factor, plus an allowance per extra stop, plus a fixed extra allowance. The three values are the defaults of
  `HopChainRule` in `Network.kt`. (With them, most of the remaining warnings are real detours or real pairs of lines; they
  may be tuned further.)
  + Print warnings for anything suspicious during this round; print the median travel time and occurrence count (in 
    trip-days) for all the hops involved.
- All other hops define line sections.
- From the set of those line sections, we can tell which stations are junctions and terminals.
- Finally, from the set of junctions and terminals we can join line sections to lines!

Since we do all of this from GTFS data alone, all junctions so far will also be stations. A line is thus defined as a
sequence of stations, with the ends always being junctions or terminals and the intermediates always being stopping
stations.

In some rare cases, even two different regional train trips might take two different paths between two junctions. If
there is at least one intermediate stop in both paths, we can tell them apart. If the travel time matches one route 
better, we can derive the path from that.
Otherwise, we need some more heuristics or a manually added hint. This is partly what the network graph is for: we 
don't have to get it right on the first try. We can tune the rules or add rules for specific lines (aka manual hints).  

The lack of alternative train paths on short routes also means that we do not expect to have to use the "travel time is
consistent" rule much.

### Finding the path of a trip

TODO(Robert): maybe I should check that algorithm and write my own explanation of it.

The path of a stop pattern or route span is the paths of its hops in order.

- A hop that is a line section takes that section.
- For any other hop, the candidates are the few shortest ways through the network, by the sum of the median travel times
  of their sections. Those that the rule for consistent travel times allows are kept, with the stations passed counting
  as extra stops.
- Of these, the hop takes the one whose estimated time matches its median travel time best. The estimate is the sum of
  the section medians minus a saving for each station passed without stopping, but at least half of that sum. (Otherwise,
  ways of many one-minute sections come out about as fast as a direct section.) The saving is measured from the
  consistent hop chains: the median of what they take longer than their hop, per extra stop.
- The median travel time of the hop is that of the stop pattern, so that two routes running non-stop between the same
  stations on different lines each get their own line.

The regular coverage of a route (see [../spec.md](../spec.md), "Timetable terms") is found from the paths of its
stop patterns and the dates on which their trips run.

### Loops, rings and warnings

A **loop** is a line whose two ends are the same junction. A **ring** is a closed chain of stopping stations without any
junction, so it does not touch the rest of the network at all, and its start is arbitrary. Both can be real (a balloon
loop, an isolated circular line), but more likely come from a missing section or a station split into two IDs. (Something
like Berlin's Ringbahn is neither: several junctions split it into plain lines.)

The kinds of warnings are listed in `WarningKind` in `Network.kt`. What they usually mean:

- **parallel-lines**: often duplicate station IDs, see [gtfs_findings.md](gtfs_findings.md).
- **unconnectable**: expected only for main route spans, whose hops may be left out of the network by the 10-date rule.
  There are no warnings about such hops of other trips.
- **ambiguous**: the two best ways use different lines and match the hop about equally well (within `AMBIGUITY_SECS` or
  the fraction given by `AMBIGUITY_DIVISOR` in `Paths.kt`). The report lists the way taken first.
- **reversal**: most come from non-stop hops that stayed line sections, which send the path back over a stop
  (Urbach – Schorndorf).

### Output files

The network and the services on it are separate files, because they change for different reasons and the timetable will
later extend only the services. Their formats are described in the KDoc of `NetworkFile` and `ServicesFile`. They say
"node" rather than "station", because junctions that are not stations will be added.

## Derivation of the long-distance network

Most parts of the rail network observe the rule "all direct trains between two stops A and B take the same path, only
with different stopping patterns". And for many of the remaining cases, the two alternative paths can be disambiguated by
mentioning an intermediate station on one of the possible alternative paths. (If the trip doesn't stop there, mention
the station in parentheses or explicitly "non-stop via X".) There are only very few direct high-speed lines with no
intermediate stop, and we can refer to those by saying "via NBS".

Filtering of edge cases:
 - We include every hop by a 101 or 102 type route that has a minimal number of daily trips for a minimum number of 
   days in the timetable period. (My suggestion: at least 3 days per number of months in the timetable period that have 
   at least 6 trips each.)  

### Step 1: derive the super-network of long-distance stations only.

TODO: before implementing this, check if it actually makes sense given the code that we already have and the experience 
of using it.

This uses a similar algorithm as above: fill in stations between hops using other trips. But we use trips of
long-distance trains only. Unlike the regional network, trains will often have alternate paths through the network,
which is why the travel-time rule becomes important here: There might be a path A-B-C-D and additionally another path
A-D which is another direct line section with no intermediate stations. (There might be junctions, but we can't derive
them from the data.)

Even on this level, routing might not have an obvious solution. We need to find the edge cases, manually resolve them,
and commit the resolutions as data files (see [../spec.md](../spec.md), "Building the network graph from the timetable
data").

A pathing problem for a very long hop usually resolves to a path using existing line sections. (So we need to save
which ones.)

A pathing problem for a short hop resolves to either a path or to defining its own line section.

### Step 2: map the super-network to the regional one

We take line sections from the super-network and map them to lines (or paths of lines) of the regional network.

Again, this is driven by the travel-time heuristic, this time with an added bonus for long-distance trains which have a
higher top speed in addition to having fewer stops.

The two kinds of resolutions are the same as above:

- either map a hop onto a path
- or define a new line section by the hop

# Extracting meaningful "typical" routes and trips

## Ideas on meaningfully grouping the Routes (via their main route spans)

- A route (or main route span) is "connected" to the stations where it starts, stops or ends.
- The "rank" of a station is the number of main route spans starting or ending there.
  Berlin Hauptbahnhof gets a capital bonus: its rank is 20. (This is to signify its importance despite having mostly
  through traffic, as part of Berlin's multi-station through-running route concept.)
- A station is a "hub station" if
    - main route spans of several routes start or end there, or
    - main route spans of several routes are connected to it, and one of them is connected to no hub station of a
      higher rank.
- A route is "dangling" as long as it is connected to no hub station, while the hub stations are found from the
  highest rank down. A route that is still dangling in the end is an "isolated route". It shares no station
  with a main route span of another route.

Only hub stations of a higher rank count in the second rule, so that stations of similar size are treated alike: if a
dangling route runs from A to B, where another route stops but no other route ends, both A and B are hub stations.

Hub stations are ordered by rank, then by the number of routes stopping there, then by name. Each route is
given the direction from its end that comes first in this order to its other end, where a station that is no hub
station comes after all hub stations.

**Regional hub stations** are found by the same rules, but only from the main route spans of the regional
routes (see "Derivation from regional train data only").

An overview page lists the hub stations in this order.
With each hub station we list the routes starting or ending there, and below those the routes merely stopping
at that station.
The route is listed by its name (with the suffix of a variant), route type, start and end station, and agency. Routes with the same short name, type and ends are
listed once, and a primary route span that is not regular is marked as "irregular".
As a navigation aid, the station names in routes are clickable.

And below all the hub stations we list all isolated routes.
