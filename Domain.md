# Domain model

This document defines the terms of the project and describes the process from the published timetable to graphical
timetables. It is all you need to know about the domain to start working on the code. Special cases, exact rules and
parameter values are left out on purpose; "Where the details are" at the end says where to find them.

The code uses the same terms as this document. "In code" is only given where the name isn't obvious.

## The model in short

The aim is a **graphical timetable**: a diagram of one railway line, or several in a row, with all passenger trains that
run there. It shows when each train passes each station, also where it doesn't stop.

The published timetable only has **trips** and where they **stop**. It neither says which **line sections** exist nor
which of them a trip uses. So most of the work is to find out both:

- The **network** is made of stations and the line sections that connect them.
- Each trip takes a **path** through this network.

The basic difficulty: if a trip stops at A and then at B, there may be stations in between that it passes, or there may
be none. A single trip doesn't tell. We compare it with other trips that do stop in between.

## Infrastructure terms

In this order, each definition only needs those before it:

| Term | Meaning | In code |
|---|---|---|
| **station** | A place where trips stop. All platforms together are one station. | |
| **node** | A point of the network that line sections connect: a station, or a place without one where tracks fork. | web: `NetworkNode` |
| **line section** | A direct connection of two neighbouring nodes, with no station in between. | `Network.sections`, web: `LineSection` |
| **terminal** | A station with one line section. | |
| **stopping station** | A station with two line sections. | |
| **junction** | A node with at least three line sections. | |
| **junction station** | A junction that is a station. In the network derived from GTFS data, all junctions are. | |
| **line** | A sequence of line sections from one junction or terminal to the next. All stations in between are stopping stations. | `NetLine`, web: `Line` |
| **network** | All lines with their nodes. | |
| **path** | A sequence of connected line sections from one station to another. It can be a single line section. | `NetworkPath` |
| **run** | A stretch of a single line. Paths and coverages are stored as lists of runs. | `LineRun`, web: `Run` |

A junction without a station usually has just three line sections, and unlike at a station, trains can't run between all
of them: where a line forks, they can't run from one branch to the other.

A line in this sense is not a numbered railway line ("Strecke 3600"), which usually continues beyond junctions. In
German, "line" is "Strecke", and "route" is "Linie".

## Timetable terms

Trip and route are defined as in GTFS:

| Term | Meaning | In code |
|---|---|---|
| **trip** | A train with its stops and times, running once per day on certain days. | `LoadedTrip` |
| **stop** | The fact that a trip stops at a station. A station where it doesn't stop is **passed**. | |
| **trip day** | One day on which a trip runs. Trips are weighted by their number of trip days. | |
| **route** | A collection of related trips with a common name, for example RE1. It has no direction. | |
| **variant** | One of several routes with the same short name in the same region. Variants are told apart by a suffix: RE1a, RE1b. | `RouteInfo.suffix` |
| **trip group** | All trips of a route that stop at the same stations in the same order, so each direction has its own. Network derivation and trip pathing judge each trip group as a whole, by its median travel times. So the grouping influences which line sections and paths we get. | `TripGroup`; `TimedTripGroup` also has the times of each trip |
| **path of a trip** | The path that a trip takes from its first to its last station. | `TripPaths` |
| **regular** | Having trips on the same weekday in most weeks of the data. Said of a route span or of a route's use of a line section, not of a single trip: the trips may differ from week to week in ID, time and stops. | `REGULAR_WEEKS` |
| **coverage** | All line sections used by the trips of a route. The **regular coverage** has only those it uses regularly. | |

A route is **long-distance** or **regional** by its route type. A few agencies run long-distance trains with a regional
route type; their routes count as long-distance. Routes of the general type "Railway" are regional or neither, depending
on their agency. All of this is in `RouteType`. (In vernacular text chat we sometimes write LD for long-distance, but 
the checked-in code and docs will always spell it out. This is a general for other acronyms as well.)

The trips of a route often have different ends. So we split a route by them:

| Term | Meaning | In code |
|---|---|---|
| **route span** | All trips of a route with the same two end points, in either direction. | |
| **primary route span** | The regular route span of a route with the most trip days, or if none is regular, simply the one with the most. | |
| **main route spans** | The primary route span and all others with enough regular trips. | `RouteSpan` |
| **typical stop sequence** | The most frequent sequence of stops between the two ends of a route span. | `typicalStopSequence` |
| **hub station** | A station where main route spans of several routes start or end, or that connects such routes to others. | `Hub` |
| **rank** | The number of main route spans that start or end at a station. | |

In texts for users, a main route span is often simply called a "route".

## Derivation terms

These are needed to find the line sections and paths:

| Term | Meaning | In code |
|---|---|---|
| **hop** | Two consecutive stops of a trip, A and B. It has no direction. | `Hop` |
| **hop chain** | A part of a trip with more than two stops. It **fills** the hop from A to B if it starts and ends there. | `HopChains` |
| **elementary line section** | The base case: a line section whose hop no hop chain fills. No trip shows a station in between, so there is no travel time to compare with. | `Network.elementary` |
| **new parallel section** | A line section whose hop is filled by a hop chain, but some trips are too fast to have run along any of them. So it is a new line section, parallel to the stations in between. | `Network.newParallel` |
| **candidate** | One of the few shortest paths from A to B that are compared with a hop. | `PathFinder.candidates` |
| **path of a hop** | The path that a trip takes from A to B: the line section between them, or the one chosen among the candidates. The path of a trip is made of the paths of its hops. | `TakenPath`, web: `HopPath` |
| **saving** | How much faster a hop is than a hop chain or path. A train that doesn't stop saves some time at each station it passes. | `SavingLimits` |
| **fit** | What the saving says: the hop is too fast, rather fast, fits, rather slow or too slow. | `Fit` |
| **10-date rule** | A hop is only taken into account if its trips run on enough dates. | `minDates` |
| **manual decision** | A row in an input file that overrides the heuristic, either about a line section or about the path of a hop. | `LineSectionDecision`, `PathingDecision` |
| **subnetwork** | A connected set of manually defined junctions and line sections that replaces the derived line sections of some related hops. It joins the rest of the network at stations. | |
| **warning** | Anything in the result that looks wrong. It is either a doubt or an oddity. | `WarningKind` |
| **doubt** | A warning that a manual decision can settle. The **reasons** in a report are its kinds of warning. | `Doubts` |
| **oddity** | A warning that no manual decision can settle. It hints at an error in the data, or it is real. | `NetworkWarning` |

## The process

Each step uses the results of those before it.

1. **Filtering:** keep only the rail routes of the GTFS data and everything that belongs to them.
2. **Pre-processing:** join platforms to stations, clean up names, tell variants apart, and find the days of each trip.
   All later steps start from this.
3. **Grouping:** find the trip groups (see "Timetable terms") and main route spans of each route, and the hub stations.
   The next two steps don't look at single trips, but at trip groups.
4. **Network derivation:** decide for each hop whether it is a line section. It is one if some trip groups are too fast
   to have run along any hop chain filling it, or if there is no such hop chain. Then join the line sections to lines.
5. **Trip pathing:** find the path of each hop in each trip group. A hop that is a line section takes it. For any other
   hop, the candidate that matches its travel time best is taken.
6. **Timetables** (not implemented yet): choose a main route span, and collect all trips on the lines of its path.
   Estimate when they pass the stations where they don't stop, at first in proportion to the travel times of the line
   sections.

Steps 4 and 5 are independent decisions. A line section can exist although some trips with this hop take another path.
Both steps read manual decisions and report warnings. We go through these to improve the network, and then run both
again.

So far, there are two separate networks, both made by steps 4 and 5. The **regional network** has the regional routes,
except those of a few agencies. 
The long-distance trains have an **abstract network** of their own. An **abstract line section** connects two
neighbouring long-distance stops. In the full network, it can be a line section, but also a whole line with regional
stops.

## Words with only one meaning

These words are easily used for something else. Please don't:

- **path:** always say of what, unless it is clear: of a trip, of a hop, or just a possible one, which is a "candidate".
- **stop:** something a trip does, not a kind of station. The kind is "stopping station". GTFS also calls a platform a
  stop, so say "GTFS stop" for that.
- **terminal:** only a node of the network. The last station of a trip is its "destination" or "end".
- **service:** only the GTFS term for the days on which trips run. What runs on the network are routes.
- **section:** fine as a short form of "line section", but not for parts of trips or lines. Don't say "segment".

## Where the details are

| Topic | Document |
|---|---|
| Filtering, pre-processing, oddities of the data | [GtfsData.md](GtfsData.md) |
| Rules for route spans, variants, directions and hub stations | [RoutesAndHubs.md](RoutesAndHubs.md) |
| Network derivation, trip pathing, manual decisions, warnings | [NetworkDerivation.md](NetworkDerivation.md) |
| Abstract network for long-distance trains | [LongDistanceNetwork.md](LongDistanceNetwork.md) |
| Merging the regional and the abstract network | [NetworkMerging.md](NetworkMerging.md) |
| Graphical timetables | [Timetable.md](Timetable.md), and [web/Spec.md](web/Spec.md), "Graphical timetable" |
