# Network derivation

How the pipeline finds the line sections and the paths of the trips: the rules, the manual decisions and the warnings.
The `network` step does this for the regional network, and the `longDistanceNetwork` step for the abstract network of the
long-distance trains. Both work in the same way, except where noted here. What only concerns the latter is in
[LongDistanceNetwork.md](LongDistanceNetwork.md). The terms are defined in [Domain.md](Domain.md), "Derivation terms". 
All of this starts from the pre-processed data, see [GtfsData.md](GtfsData.md), "Pre-processing".

A single trip doesn't tell whether its hop from A to B is a line section or passes other stations without stopping. We
can only compare its travel time with that of the trains that do stop in between. This answers two separate questions,
which are decided independently:

1. **Network derivation: which line sections exist?** A hop becomes a line section if some trip groups need it, because
   they can't have run along the stations in between. This is especially tricky when there could be parallel lines
   between two junctions. The answer is an "ambiguous line section" if the travel time doesn't clearly suggest whether
   the hop has a line section of its own or uses an existing line with stops in between.
2. **Trip pathing: which path does each trip group take?** Trips take the line section made from their hop if there is
   one. The travel times only decide about the other hops. The answer is "ambiguous pathing" if several paths through
   the network fit the travel time. This is rare for regional trains, but long-distance trains can have huge hops with
   many eligible paths.

The values of all parameters named here are only in the code. `minDates` and `pathCandidates` are parameters of both
steps.

## The regional network

- The regional network has all regional routes (see [RoutesAndHubs.md](RoutesAndHubs.md), "Regional and long-distance
  routes"), except those of the `excludedAgencies` in `RouteTypes.kt`:
  - the S-Bahn Berlin and Hamburg (`agenciesOnOwnTracks`), because they have so many stops that they crowd out the
    graph. Also, they mostly have their own tracks and thus don't interfere with other trains.
  - some long-distance trains and one museum railway's specials that have a regional route type
    (`agenciesNotRegional`). As a safeguard for a new timetable, the `network` step fails without writing anything if
    any other regional trip is longer than `MAX_REGIONAL_TRIP_KM`, summing up the distances between its stops as the
    crow flies.
  - the trains of Ceske Drahy (`foreignAgencies`), to focus on the German part of the network. Trains of German agencies
    are kept on their whole way, also abroad.
- As another safeguard for a new timetable, the `network` step also fails if an agency with routes of the type "Railway"
  is neither in `regionalRailwayAgencies` nor in `otherRailwayAgencies`.
- Unlike for long-distance trains, sequences of stops that occur only in a single trip are included. Sometimes only a
  train in the very early or late hours stops at all stations and thus testifies to their order.
- But a hop can only become a line section if at least one of the trips making it has a weekly pattern, or if these
  trips together run on at least `minDates` dates. This **10-date rule** removes extreme cases and clutter. It counts the
  trips of all routes together, because Delfi publishes many regular trips as lists of a few dates each.
- The trips themselves stay complete. Only a hop chain that contains a hop left out by this rule is ignored: it would
  replace a hop with line sections that don't exist in the network.
- The 10-date rule is deliberately weaker than the rule for regular coverage (see [RoutesAndHubs.md](RoutesAndHubs.md),
  "Route spans"): a line that is closed for construction in most weeks of our data still exists. Requiring
  `REGULAR_WEEKS` here as well would remove many real line sections.
- The 10-date rule does not apply to route spans: they are computed from all trips of their route, as everywhere.
- Trips without an arrival or departure time at some stop are left out, so every hop and hop chain has a travel time.

## Comparing a hop with a path

We compare a hop with sequences of stations from A to B that have at least one station in between. In the network
derivation, these are the hop chains filling the hop. In the trip pathing, they are paths through the network. The rules
are the same for both, so in this section, "path" also stands for a hop chain.

- *t* is the median travel time of the hop in one trip group (for the path of a route span: in all trips of its route).
- *p* is the travel time of the path: in the network derivation the median of the hop chain, in the trip pathing the sum
  of the medians of its line sections.
- *n* is the number of stations in between.
- The **saving** is *p − t*: what the hop is faster than the path. It is negative if the hop is slower.

A train that runs along the path without stopping should save some time at each station, but not too much. So the saving
has limits on both sides, and an ambiguous range between clearly right and clearly wrong:

| Result | Condition | Meaning |
|---|---|---|
| **too fast** | saving > `maxSaving` | The train can't have run along this path. |
| **rather fast** | `clearSaving` < saving ≤ `maxSaving` | Either a fast train on this path, or a shorter path. |
| **fits** | `minSaving` ≤ saving ≤ `clearSaving` | What we expect of a train that doesn't stop. |
| **rather slow** | −`maxLoss` ≤ saving < `minSaving` | Either a slow train on this path, or a longer or slower path: it skips stops, but gains little or nothing. |
| **too slow** | saving < −`maxLoss` | This path doesn't explain the travel time, and neither does a shorter one. |

The limits depend on the hop and the path:

- `maxSaving` and `clearSaving` are each a share of *t*, plus a time per station in between, plus a fixed time. All
  values of `clearSaving` are smaller.
- `minSaving` is a time per station in between, minus a fixed time. So it is negative for few stations: the timetable
  has full minutes only, and a single skipped stop often doesn't show.
- In these three, the part without the fixed time is at most half of *p*, because a train can't save more than that by
  not stopping. Without this cap, a long detour with many stations would explain any travel time.
- `maxLoss` is a share of *p* plus a fixed time.

The values are the defaults of `SavingLimits` in `SavingLimits.kt`. Those of `clearSaving` and `minSaving` are a first
try and may be tuned by looking at examples.

The two sides are not symmetric. A train that is too fast proves that there is another path. A train that is too slow
proves nothing: it may wait somewhere on this path, or take another one.

### Comparing week by week

A closure can change the travel times for some weeks. If the trips stopping in between run mostly during the closure and
the non-stop trips mostly outside of it, or the other way round, their medians don't belong together. So for the
long-distance trains, we compare week by week. The regional network doesn't do this so far.

- Each trip group is split into one for every calendar week (Monday to Sunday) in which its trips run. Each of these is
  judged on its own, and can take a path of its own.
- In *p*, only the trips in the same week count: for a hop chain, and for each line section of a path. If there are none
  in that week, those of all weeks count.
- The 10-date rule for hops counts all weeks together, as before. A verdict about a hop (see "Deriving the line
  sections") needs enough dates over all weeks. A weekly pattern is only enough if the trip group has the same verdict in
  all of its weeks: otherwise, a single unusual week could make a line section.

A closure that slows down only the trips that stop can still make a wrong line section. This takes a manual decision.

## Deriving the line sections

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

- A manual decision overrides this, see "Manual decisions about line sections".
- The travel time of a line section is the median over all trips with the hop. It is needed only to add up the travel
  times of longer paths in the trip pathing. No hop is compared with its own line section, and the verdicts are not
  kept.
- "Clear" only means that the travel times give no reason for doubt. If two lines run side by side and are about equally
  fast, the hop fits the hop chain although it has a line of its own. Only a manual decision helps there, see "Example:
  Frankfurt Süd – Frankfurt Hbf".

Then the line sections are joined to lines. Since we do all of this from GTFS data alone, all junctions so far are
junction stations.

## Finding the path of a trip

TODO(Robert): maybe I should check that algorithm and write my own explanation of it.

This is the trip pathing. The path of a trip group or route span is the paths of its hops in order. A manual decision
overrides everything that follows, see "Manual decisions about pathing".

**A hop that is a line section takes it**, however slow the trip is, see "Why trips are always
pathed onto the line section of their hop by default".

**For any other hop**, the candidates are the few shortest paths through the network, by the sum of the median travel
times of their line sections. Each is compared with the hop as described above. A candidate is **possible** if the hop
is rather fast or rather slow for it. Each trip group is decided on its own, so that a fast and a slow route with the
same hop can take different paths.

The candidates that fit are ranked by how well their estimated time matches *t*, and so are the possible ones. The
estimate is *p* minus a time for each station passed, but at least half of *p*. (Otherwise, paths of many one-minute
sections come out as very fast.) The time per station is measured in the network derivation: the median saving per
station in between, over the hop chains that a trip group fits. Two candidates match **about equally well** if they
differ by no more than `AMBIGUITY_SECS` or the fraction of *t* given by `AMBIGUITY_DIVISOR` (in `Paths.kt`). Those that
use the same lines count as one.

The first row that applies is taken:

| Decision | Condition | Path taken | Reported |
|---|---|---|---|
| **ambiguous pathing** | The hop is a line section, but fits at least one other path and is clearly slower than the others. | the line section | yes |
| **clear** | The hop is a line section. | the line section | no |
| **ambiguous pathing** | Several candidates fit about equally well. | the best match | yes |
| **clear** | At least one candidate fits. | the best match | no |
| **clear** | Only one candidate is possible. | this one | no |
| **ambiguous pathing** | Several candidates are possible. | the best match | yes |
| **inconsistent** | There are candidates, but the hop is too fast or too slow for each. | the shortest path | yes |
| **inconsistent** | There is no candidate. | none | yes |

The regular coverage of a route (see [Domain.md](Domain.md), "Timetable terms") is found from the paths of its trip
groups and the dates on which their trips run.

### Why trips are always pathed onto the line section of their hop by default

The reason is how regional trains run: one that takes a longer path with stations in between usually stops at one of
them. Then it doesn't have this hop at all, but several shorter ones. So a trip without a stop in between almost always
takes the direct line section. If it is slow, it is more likely to be waiting than to take another path.

The travel time couldn't tell the two apart anyway: a train that waits on the direct line can take as long as one on the
longer path. Only few trips are concerned, see [GtfsData.md](GtfsData.md), "Measurements behind the network derivation".

So these hops are reported as `ambiguous-pathing` only for trip groups that fit another path **and** are clearly slower:
by more than `CLEARLY_SLOWER_SECS` (in `TripPaths.kt`, a first try) than the median of the trips with the hop that fit
no other path. If there are no such trips, they are compared with the median travel time of the line section. This second
case is needed where even the fast trips fit another path, as between Frankfurt Süd and Frankfurt Hbf.

If the line section is elementary and no trip is at least rather fast for all other paths, the question is rather whether
the line section exists. That is reported as `unproven-section`, see "Line section doubts".

Two limits of this rule:

- It says nothing about hops **without** a line section of their own. Regional trains often pass stations there without
  stopping, for example an RE on the line of an S-Bahn. There, the travel time decides.
- It doesn't hold for long-distance trains, which pass most stations without stopping, whichever path they take.

## Manual decisions

We want to regenerate the network from new GTFS data, or after changing the algorithms or their parameters. Then we want
to reuse all manual decisions made so far, and also see any new doubts. Therefore, we separate the output files with the
doubtful cases, written by the pipeline, from the input files with the decisions, written by the user. There is
such a pair for each of the two questions, see "The three files".

Each network has its own files. The paths in this document are those of the regional network. The files of the
long-distance network have the same names, in the subfolder `long-distance/` of the same folders.

### How to decide

1. **First the line sections:** go through `line-section-doubts.csv` from the top, as the hops with the most trip days
   come first. A doubt often comes from a few trips only: a low number in `doubtful_trip_days` means that the case can
   wait. The hops can be decided in any order, without runs in between: a trip that runs A … B … Z shows that B is on a
   path from A to Z, however the hop from A to B is decided.
2. To decide a case, copy its row to the input file and fill in the `decision`. The columns after `comment` can stay.
3. **Run `./gradlew network` (or `longDistanceNetwork`) again:** a missing line section often causes doubts about pathing as well, and adding it
   settles them.
4. **Then the pathing:** `pathing-doubts.csv` has a row for each path that comes into question, the one that most trips
   take now first. Copy the row of the right path to the input file. Copying the first one confirms the heuristic. If all
   routes with the hop should take the same path, one row is enough: empty its `route`.

The input files are not only for cases in the output files: some wrong decisions look clear to the heuristic. Decided
cases stay in the output files, so that they can be checked after the network has changed. The oddities can be read at
any time.

The columns are described in the KDoc of the code: `parseLineSectionDecisions` and `parsePathingDecisions` for the input
files, `sectionDoubtsCsv`, `pathingDoubtsCsv` and `warningsCsv` for the output files.

### Checks when reading the input files

Mistakes in the input files stop the run before anything is written. All of them are reported together: missing columns
or values, unknown decisions, two rows for the same case, or a name that clearly doesn't belong to its station ID. The
last one catches a wrongly copied ID, which would otherwise be easy to misread. The comparison of names is lenient (upper
and lower case, punctuation, additions like "Bahnhof" or "Bf").

Problems that new data or another decision can cause are no errors, but warnings in the output file, see "Warnings about
manual decisions".

## Manual decisions about line sections

There is only one question per hop: does it get a line section of its own? The decision holds for both directions and
all routes. It has no say in which path a trip takes, except that it changes which line sections there are.

| Decision | Line section? | Trips with the hop |
|---|---|---|
| `section` | yes | They take it, unless a manual decision about pathing says otherwise. |
| `no-section` | no | They run along line sections defined by other hops, found by the trip pathing. |
| `ignore` | no | They are left out, because they are too unusual to derive a network from. |
| no row | The heuristic decides, as for nearly all hops. | The heuristic decides. |

- **`section`** overrides both the verdicts and the 10-date rule, so hop chains containing this hop are no longer
  ignored. If `ignore` rows leave out all trips with the hop, it has no travel time and can't become a line section
  (`manual-unused`).
- **`no-section`** overrides only the verdicts, not the 10-date rule.
- **`ignore`** is applied before anything else. It leaves out the trips of all routes, with all their hops, not just the
  ambiguous one. So their hop chains fill no other hops either, and they count neither for coverage nor for route spans
  in the data of the frontend. Other steps, like the hub stations page, still include them.

The input file is `pipeline/data/manual/line-section-decisions.csv`, with one row per hop:

```csv
from_id,from_name,to_id,to_name,decision,comment
de:06412:912,Frankfurt (Main) Südbahnhof,de:06412:10,Frankfurt (Main) Hbf,section,direct line beside the S-Bahn tunnel
```

### Example: Frankfurt Süd – Frankfurt Hbf

RB58 and several RE routes run non-stop between Frankfurt Süd and Frankfurt Hbf, most of them in 5 to 7 minutes. The
S-Bahn stops 5 times in between, in the tunnel, and takes 10 minutes. That is a normal saving for trains that don't
stop, so the network derivation finds that they fit the existing line and makes no line section. The trains are then
routed through the S-Bahn tunnel or on a detour via Stadion. The decision `section` adds the missing line, and the trip
pathing sends these trains over it.

This hop is listed in the output file only by luck: the slow trips of RB58 take 12 to 15 minutes, which is too slow for
the tunnel (`slow-hop`). The fast trains alone would give no reason for doubt. With the line section, the slow trips
take it as well, but are reported as `ambiguous-pathing`, because they also fit the path via Offenbach.

## Manual decisions about pathing

A decision states which path the trips of a route take over a hop, or those of all routes with the hop. A row for a
single route takes precedence over one for all routes. It doesn't change which line sections exist, nor their travel
times.

The input file is `pipeline/data/manual/pathing-decisions.csv`, with one row per hop and route:

```csv
from_id,from_name,to_id,to_name,route,via_ids,via_names,comment
de:06412:912,Frankfurt (Main) Südbahnhof,de:06412:10,Frankfurt (Main) Hbf,RB58,direct,,
```

The path is given by one or more stations that it passes, or as `direct` for the line section of the hop itself. It
holds for the trips in both directions.

- The path is taken without looking at the travel time, also for the route spans.
- If a decision is impossible, the paths are found as if there were no row: by the row for all routes, if there is one,
  or else by the heuristic.
- A decision can't tell apart the fast and slow trips of the same route. If that turns out to be needed, a range of
  travel times can be added as optional columns.
- If there are too many doubtful cases, a column with an ambiguity score can be added to the output file, so that cases
  that are only somewhat ambiguous can be filtered out.

### The via stations

The path is put together from the shortest paths, by the sum of the median travel times, from one end to the first via
station, from there to the next, and so on to the other end. No station is passed twice. The line section of the hop
itself, if there is one, is only used for `direct`.

Each part avoids the stations already passed and the via stations still to come. If there is no such path, the decision
is impossible, even if a longer first part would leave one. As each part is the shortest on its own, a single via
station can lead to an unexpected detour. A second one usually fixes that.

The path doesn't have to be among the few candidates that the heuristic searches. So the input file can also give a
longer path that the output file doesn't list.

Giving some stations instead of the whole path keeps the file valid if a station is added or the network changes
somewhere along the path. One station is almost always enough. Several are possible mainly for the long-distance trains:
the format is meant to work for them as well, and their hops are longer and have more possible paths.

No stations give exactly the path if it has a line section that is slower than another path between its ends, for example
Göttingen – Arenshausen. Then `via_ids` is empty in the output file, and copying the row is an error.

## Warnings

Both steps report everything about their network that looks doubtful, and print the number of warnings
of each kind.

### The three files

A warning goes to the file that belongs to the input file which can resolve it:

| Output file in `pipeline/data/reports/` | Resolved by, in `pipeline/data/manual/` | One row per |
|---|---|---|
| `line-section-doubts.csv` | `line-section-decisions.csv` | hop |
| `pathing-doubts.csv` | `pathing-decisions.csv` | hop, route and path |
| `network-oddities.csv` | no input file | warning |

The output files are committed. Their names and sort orders are fixed, so that Git shows what has changed.

**From one file to the other:** some warnings say that a hop has no good path through the network. The first question is
then whether its line section is missing. Once the input file has the decision `no-section` for the hop, that is
settled, and the remaining question is which path to take. So these warnings move from `line-section-doubts.csv` to
`pathing-doubts.csv`. They are marked with "→ pathing" below.

A hop can be in both files if it has reasons of both kinds. Trips with a manual decision about their path cause no more
warnings of the trip pathing, except those about the decision itself, and `unproven-section`, because it asks whether the
line section exists at all.

### Line section doubts

| Reason | Found by | Condition | Likely causes |
|---|---|---|---|
| `rather-fast` | derivation | Ambiguous line section: some trips are rather fast for a hop chain, and fit none. | A fast train on the existing line, or a shorter line of its own. |
| `rather-slow` | derivation | Ambiguous line section: some trips are rather slow for a hop chain, and fit none. | A slow train on the existing line, or a longer or slower line of its own. |
| `slow-hop` | derivation | The verdict "inconsistent" counts: trains with fewer stops are much slower than those with more. | The train waits on the way, for example for a crossing train or before a last station. Or it takes a longer line where no train stops. |
| `unconnectable` | pathing | A hop has no candidate. | The 10-date rule left out the hop, or a manual decision `no-section` forbids its line section. |
| `no-fast-path` → pathing | pathing | The hop is too fast for all candidates. | The line section is missing, because these trips don't meet the 10-date rule or a manual decision forbids it. |
| `no-matching-path` → pathing | pathing | The hop is too fast for some candidates and too slow for all others. | The right path is missing in the network or not among the candidates searched. |
| `forced-reversal` → pathing | pathing | The path of a trip uses a line section twice, and no other candidate of the hops concerned avoids it. | A line section is missing, or one made from a non-stop hop sends the path back over a stop (Urbach – Schorndorf). |
| `detour` → pathing | pathing | The path taken is more than `DETOUR_FACTOR` times as long as the distance between the two ends, and these are at least `MIN_DETOUR_KM` apart (in `TripPaths.kt`, a first try). Both distances are as the crow flies. | A line section is missing, but the travel time fits a detour by chance. Can be real in the mountains or at a bay. |
| `unproven-section` | pathing | The line section is elementary, and no trip group with the hop is at least rather fast for all other paths through the network. Not reported if there is no other path. | No single trip stops at all the stations in between, so the network derivation had nothing to compare with (Grunbach – Urbach). Real for many short hops, for example of trams. |
| `unused-section` | pathing | No trip takes a line section, because manual pathing sends all trips with its hop along another path. | The line section should not exist: decide `no-section`. |

- `detour` is the only check that finds wrong results that look clear by their travel time.
- For `unproven-section`, a trip that is rather fast is evidence enough. If only those that are too fast counted, many
  real lines that are part of a triangle would be reported (Konz). A slow trip proves nothing (Göttingen – Arenshausen).
- `unconnectable` doesn't move to the other file, because there is no path to choose from.
- `forced-reversal` is reported for each hop concerned that is no line section. The other candidates are those that the
  hop fits, or if it fits none, those that are possible, as for the choice of the path.
- The reasons found by the trip pathing are not reported for the trips with a hop left out by the 10-date rule, but only
  for main route spans with it.

### Pathing doubts

| Reason | Condition | Likely causes |
|---|---|---|
| `ambiguous-pathing` | Several paths are possible for some trips. If the hop is a line section, it is reported only for trips that fit another path and are clearly slower than the others, see "Why trips are always pathed onto the line section of their hop by default". | Lines that are about equally fast. On a line section: the train waits, or takes the other path after all. |
| `no-slow-path` | The hop is too slow for all candidates. | The train waits on the way, or the longer path it takes is not among the few candidates searched. The input file can give that path. |
| `avoidable-reversal` | The path of a trip uses a line section twice, but another candidate of a hop concerned avoids it. | The heuristic chose the wrong path, because it looks at each hop on its own. Or the train really turns around. |
| `mixed-paths` | Trips of the same route take different paths over the same hop. | Small differences in travel time send some trips along another path. Or some trips really take a diversion. |
| the reasons marked "→ pathing" above | The hop has the decision `no-section` in `line-section-decisions.csv`. | See above. |

All of them are found by the trip pathing, and are reported per hop and route.

### Warnings about manual decisions

These are in the output file that belongs to the input file with the decision. A decision that no trip needs anymore
still gets a row, with the columns for numbers left empty.

| Reason | Files | Condition | What to do |
|---|---|---|---|
| `manual` | both | There is a decision. This is no warning, but keeps the decision visible. | Nothing. |
| `manual-unused` | both | No trip has the hop (of this route), for example because a station ID is no longer in the data, or because `ignore` rows leave out all these trips. An `ignore` row itself is unused only if there is no such trip in the data. | Remove or correct the row. |
| `manual-redundant` | both | The heuristic would decide the same and have no doubt about it. For pathing: without the row, all trips would take the same path without a doubt, also if there is a row for all routes. | The row can be removed. |
| `manual-impossible` | pathing | There is no such path: a via station is not in the network or can't be reached without passing a station twice, or the path is `direct`, but the hop is no line section. The heuristic decides instead. | Correct the row, or add the line section. |
| `manual-too-fast` | pathing | Some trips are too fast for the path given. | Check the row: these trips can't have run along this path. |

- A decision that agrees with a heuristic in doubt is not redundant: it confirms the result, for example `no-section`
  for a hop with `rather-slow`.
- The other reasons are still listed beside the decision. Only the doubts of the trip pathing depend on the network with
  the decision.
- `ignore` is never redundant.
- There is no warning for trips that are too slow for the path given, because a slow train may just be waiting.

### Oddities

Neither input file can resolve these. They hint at errors in the data or are real.

| Kind | Condition | Likely causes |
|---|---|---|
| `parallel-lines` | Two or more lines connect the same two stations, and none of them is a single line section. | Often duplicate station IDs, see [GtfsData.md](GtfsData.md). Can be real. |
| `loop` | The two ends of a line are the same junction. | A missing line section, or a station split into two IDs. Can be real (a balloon loop). |
| `ring` | A closed chain of stopping stations has no junction, so it doesn't touch the rest of the network, and its start is arbitrary. | As for a loop. Can be real (an isolated circular line). Berlin's Ringbahn is no ring: several junctions split it into plain lines. |
| `repeated-section` | A trip uses a line section twice, and both hops are line sections: it stops at A, B and A again. | Usually real: the train serves a branch and comes back. |
| `isolated-part` | A part of the network is not connected to the rest. | A station split into two IDs, or a hop left out by the 10-date rule. Can be real (narrow-gauge railways, lines abroad). |

Station errors found this way are fixed in `stationParts` in `Preprocessing.kt`.

### Considered, but left out for now

- New parallel sections, which used to be part of `parallel-lines`: the network derivation has found their trips too fast
  for the stations in between, so there is no doubt. And lines end at junctions, so it would depend on whether there
  happens to be one in between.
- Implausibly fast line sections, which would hint at wrong times or coordinates: there are none.
- Different station IDs close together: mostly real neighbouring tram stops.

## Output files

The network and the routes on it are separate files, because they change for different reasons and the timetable will
later extend only the routes. Their formats are described in the KDoc of `NetworkFile` and `RoutesFile`. They say "node"
rather than "station", because junctions that are not stations will be added.
