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
- A **hop chain** is a trip segment with more than two stops. It **fills** a hop if it has the same two ends.
- A **trip group** is the set of all trips of a route that stop at the same stations in the same order.

A single trip doesn't tell whether its hop from A to B is a line section or passes other stations without stopping. We can
only compare its travel time with that of the trains that do stop in between. This answers two separate questions, in
two steps:

1. **Which line sections exist?** A hop becomes a line section if some trips need it, because they can't have run along
   the stations in between.
2. **Which path does each trip group take?** For now, trips take the line section made from their hop if there is one. The
   travel times only decide about the other hops.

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

**Draft:** the following sections up to "Inconsistencies" describe the planned heuristics. The code still decides by a
single limit (`HopChainRule` in `Network.kt`), using the median travel time of all trips with the hop.

### Comparing a hop with a way

Both steps compare a hop with a **way**: a sequence of stations from A to B with at least one station in between. In
step 1, the ways are the hop chains filling the hop, in step 2 they are ways through the network.

- *t* is the median travel time of the hop in one trip group (for the path of a route span: in all trips of its route).
- *w* is the travel time of the way: in step 1 the median of the hop chain, in step 2 the sum of the medians of its line
  sections.
- *n* is the number of stations in between.
- The **saving** is *w − t*: what the hop is faster than the way. It is negative if the hop is slower.

A train that runs along the way without stopping should save some time at each station, but not too much. So the saving
has limits on both sides, and an ambiguous range between clearly right and clearly wrong:

| Result | Condition | Meaning |
|---|---|---|
| **too fast** | saving > `maxSaving` | The train can't have run along this way. |
| **rather fast** | `clearSaving` < saving ≤ `maxSaving` | Either a fast train on this way, or a shorter way. |
| **fits** | `minSaving` ≤ saving ≤ `clearSaving` | What we expect of a train that doesn't stop. |
| **rather slow** | −`maxLoss` ≤ saving < `minSaving` | Either a slow train on this way, or a longer or slower way: it skips stops, but gains little or nothing. |
| **too slow** | saving < −`maxLoss` | This way doesn't explain the travel time, and neither does a shorter one. |

The limits depend on the hop and the way:

- `maxSaving` and `clearSaving` are each a share of *t*, plus a time per station in between, plus a fixed time. All values
  of `clearSaving` are smaller. Neither exceeds half of *w* plus its fixed time, because a train can't save more than that
  by not stopping. Without this cap, a long detour with many stations would explain any travel time.
- `minSaving` is a time per station in between, minus a fixed time. So it is negative for few stations: the timetable
  has full minutes only, and a single skipped stop often doesn't show.
- `maxLoss` is a share of *w* plus a fixed time.

The present `HopChainRule` has two of the limits, which are the starting values: `isConsistent` is `maxSaving`, and
`isFaster` is `maxLoss`. The others have to be found by looking at examples.

The two sides are not symmetric. A train that is too fast proves that there is another way. A train that is too slow
proves nothing: it may wait somewhere on this way, or take another one.

### Step 1: deriving the line sections

Each trip group with the hop gets a verdict, by comparing it with all the hop chains filling the hop:

| Verdict | Condition |
|---|---|
| **existing line** | It fits at least one hop chain. |
| **direct line** | No hop chain fills the hop, or the trip group is too fast for all of them. |
| **ambiguous** | It fits none, but is rather fast or rather slow for at least one. |
| **inconsistent** | None of the above: it is too slow for at least one hop chain, and too fast for any others. |

A verdict counts only if the trips of all trip groups with this verdict together meet the 10-date rule. (If the hop
meets the rule, but none of its verdicts does, the verdict with the most trip days counts.) The verdicts that count
decide about the hop. The first row that applies is taken:

| Decision | Condition | Line section? | Reported |
|---|---|---|---|
| **clear** | at least one verdict "direct line" | yes | no |
| **inconsistent** | at least one verdict "inconsistent" | no | yes |
| **ambiguous line section** | at least one verdict "ambiguous" | no | yes, with the side: rather fast or rather slow |
| **clear** | only verdicts "existing line" | no | no |

- An entry in the manual input file overrides the decision and the 10-date rule, see
  [../feature-ambiguous-line-section.md](../feature-ambiguous-line-section.md).
- The travel time of a line section is the median over all trips with the hop. It is needed only to add up the travel times
  of longer ways in step 2. No hop is compared with its own line section, and the verdicts are not kept.
- "Clear" only means that the travel times give no reason for doubt. If two lines run side by side and are about equally
  fast, the hop fits the hop chain although it has a line of its own. For example, most regional trains between Frankfurt
  Süd and Frankfurt Hbf take 5 to 7 minutes, and the S-Bahn in the tunnel 10 minutes with 5 stops in between. Only a manual
  entry helps there.

From the set of line sections, we can tell which stations are junctions and terminals, and join the line sections
between them to lines.

Since we do all of this from GTFS data alone, all junctions so far will also be stations. A line is thus defined as a
sequence of stations, with the ends always being junctions or terminals and the intermediates always being stopping
stations.

### Finding the path of a trip

TODO(Robert): maybe I should check that algorithm and write my own explanation of it.

This is step 2. The path of a trip group or route span is the paths of its hops in order.

**A hop that is a line section takes it.** This is a simplification for now, because a correct network matters more than
the last details of the pathing. We don't try to tell which trains are too slow for their direct line section: this would
need a travel time for the section that doesn't depend on the slow trains themselves, and a slow train may just be waiting.
Instead, the hop is reported as ambiguous pathing for each trip group that also fits another way. For example, RB58 takes
12 to 15 minutes between Frankfurt Süd and Frankfurt Hbf, which also fits the way via Offenbach.

**For any other hop**, the candidates are the few shortest ways through the network, by the sum of the median travel times
of their line sections. Each is compared with the hop as described above. A candidate is **possible** if the hop is rather
fast or rather slow for it. Each trip group is decided on its own, so that a fast and a slow route with the same hop can
take different ways.

The candidates that fit are ranked by how well their estimated time matches *t*, and so are the possible ones. The
estimate is *w* minus a time for each station passed, but at least half of *w*. (Otherwise, ways of many one-minute
sections come out as very fast.) The time per station is measured in step 1: the median saving per station in between, over
the hop chains that a trip group fits. Two candidates match **about equally well** if they differ by no more than
`AMBIGUITY_SECS` or the fraction of *t* given by `AMBIGUITY_DIVISOR` (in `Paths.kt`). Those that use the same lines count
as one.

The first row that applies is taken:

| Decision | Condition | Path taken | Reported |
|---|---|---|---|
| **ambiguous pathing** | The hop is a line section, and fits at least one other way. | the line section | yes |
| **clear** | The hop is a line section. | the line section | no |
| **ambiguous pathing** | Several candidates fit about equally well. | the best match | yes |
| **clear** | At least one candidate fits. | the best match | no |
| **clear** | Only one candidate is possible. | this one | no |
| **ambiguous pathing** | Several candidates are possible. | the best match | yes |
| **inconsistent** | There are candidates, but the hop is too fast or too slow for each. | the shortest way | yes |
| **inconsistent** | There is no candidate. | none | yes |

The regular coverage of a route (see [../spec.md](../spec.md), "Timetable terms") is found from the paths of its
trip groups and the dates on which their trips run.

### Inconsistencies

These are all the reasons for reporting an inconsistency. Those of step 2 about a single hop concern only hops
that are no line section. They hint at an error in the data, a missing line section or an unusual train.

Travel times:

| Reason | Step | Condition | Likely causes |
|---|---|---|---|
| **slow-hop** | 1 | The verdict "inconsistent" counts: trains with fewer stops are much slower than those with more. | The train waits on the way, for example for a crossing train or before a terminus. Or it takes a longer line where no train stops. |
| **no-slow-way** | 2 | The hop is too slow for all candidates. | As above, for a single trip group. Or the longer way is not among the few candidates searched. |
| **no-fast-way** | 2 | The hop is too fast for all candidates. | The line section is missing, because these trips don't meet the 10-date rule or a manual entry forbids it. |
| **no-matching-way** | 2 | The hop is too fast for some candidates and too slow for all others. | The right way is missing in the network or not among the candidates searched. |

Topology:

| Reason | Step | Condition | Likely causes |
|---|---|---|---|
| **parallel-lines** | 1 | Two or more lines connect the same two stations. | Often duplicate station IDs, see [gtfs_findings.md](gtfs_findings.md). Can be real. |
| **loop** | 1 | The two ends of a line are the same junction. | A missing line section, or a station split into two IDs. Can be real (a balloon loop). |
| **ring** | 1 | A closed chain of stopping stations has no junction, so it doesn't touch the rest of the network, and its start is arbitrary. | As for a loop. Can be real (an isolated circular line). Berlin's Ringbahn is no ring: several junctions split it into plain lines. |
| **unconnectable** | 2 | A hop has no candidate. | The 10-date rule left out the hop, or a manual entry forbids its line section. Hops left out by the 10-date rule are reported only for main route spans. |
| **reversal** | 2 | A path uses a line section twice. | Usually a line section made from a non-stop hop, which sends the path back over a stop (Urbach – Schorndorf). |

For each reported hop, the report shows the median travel time and the trip days of everything involved.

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
which is why the travel times become important here: There might be a path A-B-C-D and additionally another path
A-D which is another direct line section with no intermediate stations. (There might be junctions, but we can't derive
them from the data.)

Even on this level, routing might not have an obvious solution. We need to find the edge cases, manually resolve them,
and commit the resolutions as data files (see [../spec.md](../spec.md), "Building the network graph from the timetable
data").

As in the regional network, whether a hop gets a line section and which path a trip takes are separate decisions. Very
long hops usually need no line section of their own, but have several possible paths. (So we need to save which one is
taken.)

### Step 2: map the super-network to the regional one

We take line sections from the super-network and map them to lines (or paths of lines) of the regional network.

Again, this is driven by the travel-time heuristic, this time with an added bonus for long-distance trains which have a
higher top speed in addition to having fewer stops. A line section of the super-network that fits no path of the regional
network becomes a new line section there.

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
