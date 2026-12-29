# Network derivation

How the `network` step of the pipeline finds the line sections and the paths of the trips: the rules, the manual
decisions and the warnings. The terms are defined in [Domain.md](Domain.md), "Derivation terms". All of this starts from
the pre-processed data, see [GtfsData.md](GtfsData.md), "Pre-processing".

A single trip doesn't tell whether its hop from A to B is a line section or passes other stations without stopping. We
can only compare its travel time with that of the trains that do stop in between. This answers two separate questions,
which are decided independently:

1. **Network derivation: which line sections exist?** A hop becomes a line section if some trip groups need it, because
   they can't have run along the stations in between, or because of a manual decision. This is especially tricky when
   there could be parallel lines between two junctions.
2. **Trip pathing: which path does each trip group take?** Trips take the line section made from their hop if there is
   one. The travel times only decide about the other hops. This is trivial for trips that stop everywhere. Those that
   don't may have several parallel paths to choose from.

Both can be ambiguous:

 - "ambiguous line section" when a hop's travel time doesn't clearly suggest if it goes via a line section of its own or
   an existing line with intermediate stops.
 - "ambiguous pathing" when several paths through the network fit a hop's travel time. (One of them could be the line
   section of the hop itself.)

Trip pathing is very important for long-distance trains, because they can have huge hops with many eligible paths. For
regional trains, there is much less ambiguity.

## The regional network

One of the basic tasks of the data derivation is to determine whether a hop corresponds to a line section or not.
Sometimes only a train in the very early or late hours stops at all stations and thus testifies to their order, which is
why (unlike for the long-distance part) we include trips that have a unique sequence of stops, as long as they run on
sufficiently many days.

Pragmatic definitions:
 - The regional network has all regional routes, which are those of route_type 106 and 109, except the S-Bahn Berlin and
   Hamburg, because those have so many stops they crowd out the graph. (Also they mostly have their own tracks, thus
   don't interfere with other trains.)
 - Some long-distance trains and one museum railway's specials also have a regional route type. They are left out by a
   list of agencies, `agenciesNotRegional` in `RouteTypes.kt`, which includes all `longDistanceAgencies`. As a safeguard
   for a new timetable, the `network` step fails without writing anything if any other regional trip is longer than
   `MAX_REGIONAL_TRIP_KM`, summing up the distances between its stops as the crow flies.
 - The trains of Ceske Drahy are left out as well (`foreignAgencies`), to focus on the German part of the network.
   Trains of German agencies are kept on their whole way, also abroad.
 - Stopping sequences that occur only in a single trip are to be included as valuable (usually off-hours) input data.
 - But a hop can only become a line section if at least one of the trips making it has a weekly pattern, or if these
   trips together run on at least 10 (configurable) dates. This **10-date rule** removes extreme cases and clutter. It
   counts the trips of all routes together, because Delfi publishes many regular trips as lists of a few dates each.
 - The trips themselves stay complete. Only a hop chain that contains a hop left out by this rule is ignored: it would
   replace a hop with line sections that don't exist in the network.
 - The 10-date rule is deliberately weaker than the rule for regular coverage (see [RoutesAndHubs.md](RoutesAndHubs.md),
   "Route spans"): a line that is closed for construction in most weeks of our data still exists. Requiring 5 of the 7
   weeks would remove about 180 line sections, most of them real.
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

- An entry in the manual input file for line sections overrides the decision, and `section` also overrides the 10-date
  rule, see "Manual decisions about line sections".
- The travel time of a line section is the median over all trips with the hop. It is needed only to add up the travel
  times of longer paths in the trip pathing. No hop is compared with its own line section, and the verdicts are not
  kept.
- "Clear" only means that the travel times give no reason for doubt. If two lines run side by side and are about equally
  fast, the hop fits the hop chain although it has a line of its own. For example, most regional trains between
  Frankfurt Süd and Frankfurt Hbf take 5 to 7 minutes, and the S-Bahn in the tunnel 10 minutes with 5 stops in between.
  Only a manual entry helps there.

From the set of line sections, we can tell which stations are junctions and terminals, and join the line sections
between them to lines.

Since we do all of this from GTFS data alone, all junctions so far will also be stations. A line is thus defined as a
sequence of stations, with the ends always being junctions or terminals and the intermediates always being stopping
stations.

## Finding the path of a trip

TODO(Robert): maybe I should check that algorithm and write my own explanation of it.

This is the trip pathing. The path of a trip group or route span is the paths of its hops in order.

An entry in the manual input file for pathing overrides everything that follows, see "Manual decisions about pathing".

**A hop that is a line section takes it**, however slow the trip is. A regional train on a longer path would usually
stop at one of the stations in between, and then it wouldn't have this hop. The reasoning and its limits are in "Why
trips take the line section of their hop". The hop is reported as ambiguous pathing only for trip groups that also fit
another path and are clearly slower than the other trips with the hop. For example, RB58 takes 12 to 15 minutes between
Frankfurt Süd and Frankfurt Hbf, which also fits the path via Offenbach.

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

### Why trips take the line section of their hop

If a hop has a line section of its own, the heuristic sends all regional trips with this hop over it, however slow they
are. Only the input file can send them along another path.

The reason is how regional trains run: one that takes a longer path with stations in between usually stops at one of
them. Then it doesn't have this hop at all, but several shorter ones. So a trip without a stop in between almost always
takes the direct line section. If it is slow, it is more likely to be waiting than to take another path.

The travel time couldn't tell the two apart anyway: a train that waits on the direct line can take as long as one on the
longer path. In the data of 2026-12-29, this concerns few trips:

- Of all trip days on hops with a line section, 1.1 % also fit another path (108 of 6,848 hops).
- Only 0.02 % are also more than 3 minutes slower than the trips that clearly take the line section (19 hops). Some hops
  have no such trips to compare with.

So these hops are reported as `ambiguous-pathing` only for trip groups that fit another path **and** are clearly slower:
by more than 3 minutes (a first try) than the median of the trips with the hop that fit no other path. If there are no
such trips, they are compared with the median travel time of the line section. The second case is needed for Frankfurt
Süd – Frankfurt Hbf, for example, where the fast trips fit the S-Bahn tunnel as well. In the data of 2026-12-29, this
reports about 20 hops instead of 108.

If no hop chain fills the hop and no trip is at least rather fast for all other paths, the question is rather whether
the line section exists. That is reported as `unproven-section`, see "Warnings".

Two limits of this rule:

- It says nothing about hops **without** a line section of their own. Regional trains often pass stations there without
  stopping, for example an RE on the line of an S-Bahn. This concerns about 1,700 hops, and the travel time decides.
- It doesn't hold for long-distance trains, which pass most stations without stopping, whichever path they take.

## Manual decisions

We want to regenerate the network graph from new GTFS data when that comes out. We also want to regenerate when changing
the derivation algorithms or one of their parameters.

In all those cases, we want to reuse any manual decisions that have been made for previous runs, while also surfacing
any new ambiguities. Therefore, we separate:

- a file written by the `network` step, listing the doubtful cases it found and how each is currently resolved.
- a file written by the user, the "manual input file", which states how specific cases should be resolved.

To resolve a case, copy its row from the first file to the second and fill in or correct the decision. There is such a
pair of files for each of the two questions, see "The three files". Decide the line sections first, because the possible
paths depend on them: a missing line section can make a case of pathing look doubtful, and adding it often settles the
case.

For now, this covers only the regional network.

### Checks when reading the input files

Errors stop the run before anything is written. All of them are reported together. For both files:

- a name that clearly doesn't belong to its station ID. The comparison is lenient (upper and lower case, punctuation,
  additions like "Bahnhof" or "Bf"). This catches a wrongly copied ID, which would otherwise be easy to misread.
- two rows for the same hop, in either direction (for pathing: and the same route).
- a row without two different station IDs, or a missing column.

For the line sections:

- an unknown or empty `decision`. An empty one is not taken as a default, because it could also mean "not decided yet".

For pathing:

- no `via_ids`. An empty one is not taken as a default, because it could also mean "not decided yet".
- a different number of via names than via IDs. Their names are checked like the others.
- a via station that is given twice or is an end of the hop.

An ID that is not in the data has no name to compare with, so it is no error. Problems that new data or another decision
can cause are warnings in the output file instead, see "Warnings about manual decisions".

## Manual decisions about line sections

There is only one question per hop: does it get a line section of its own? The possible answers are:

- **section**: yes, the hop is a line section.
- **no-section**: no, its trips run along line sections defined by other hops.
- **ignore**: the trips with this hop are left out, because they are too unusual to derive a network from.

Which path a trip takes through the network is a separate question, and this input file has no say in it, except that it
changes which line sections there are. But ambiguous pathing can be a sign that a line section is missing.

### Example: Frankfurt Süd – Frankfurt Hbf

RB58 and several RE routes run non-stop between Frankfurt Süd and Frankfurt Hbf, most of them in 5 to 7 minutes. The
S-Bahn stops 5 times in between, in the tunnel, and takes 10 minutes. That is a normal saving for trains that don't
stop, so the network derivation finds that they fit the existing line and makes no line section. The direct line is
missing in the network, and the trains are routed through the S-Bahn tunnel or on a detour via Stadion. The decision
`section` for this hop adds the missing line, and the trip pathing sends these trains over it.

This hop is listed in the output file only by luck: the slow trips of RB58 take 12 to 15 minutes, which is too slow for
the tunnel (`slow-hop`). The fast trains alone would give no reason for doubt. So the input file is not only for hops in
the output file: some wrong decisions look clear to the heuristic.

The slow trips of RB58 take the new line section as well, unless a manual decision about pathing sends them along
another path.

### Input file for line sections

`pipeline/data/manual/line-section-decisions.csv`, one row per hop. Without this file, the heuristic decides everything.

| Column | Content |
|---|---|
| `from_id`, `from_name` | one end of the hop: station ID and user-facing name |
| `to_id`, `to_name` | the other end |
| `decision` | `section`, `no-section` or `ignore` |
| `comment` | optional: the reason for the decision |

```csv
from_id,from_name,to_id,to_name,decision,comment
de:06412:912,Frankfurt (Main) Südbahnhof,de:06412:10,Frankfurt (Main) Hbf,section,direct line beside the S-Bahn tunnel
```

- A hop has no direction: the two ends can be given in either order.
- There is no column for a route, because a line section exists for all routes or for none.
- Everything after `comment` is ignored, so that whole rows of the output file can be copied.

### Effect of decisions about line sections

| Row for the hop | Line section? | Trips with the hop |
|---|---|---|
| none | the heuristic decides, as without the file. This is the case for nearly all hops, and creates almost all of the network. | the heuristic decides |
| `section` | yes | they take the new line section, unless manual pathing says otherwise |
| `no-section` | no, even if the heuristic would make it one | the heuristic or manual pathing finds a path along other line sections |
| `ignore` | no | left out |

The order is:

1. **Leave out the trips of `ignore` rows**, of all routes and with all their hops, not just the ambiguous one. So their
   hop chains fill no other hops either, and they count neither for coverage nor for route spans in the data of the
   frontend. Other steps, like the hub stations page, still include them.
2. **Find the line sections**: by the input file for the hops with a row, by the heuristic for all others. A `section`
   row overrides both the verdicts and the 10-date rule, so hop chains containing this hop are no longer ignored. A
   `no-section` row overrides only the verdicts. If all trips with the hop of a `section` row are left out by `ignore`
   rows, it has no travel time and can't become a line section (`manual-unused`). The line sections are then joined to
   lines.
3. **Find the paths** of the trips with the heuristic and the input file for manual pathing. If there is no path for a
   hop, for example after a `no-section` row, it is reported as unconnectable.

### Report on line sections

`pipeline/data/reports/line-section-doubts.csv`, one row per hop. The name has no date or counter: the file is committed
like the other reports, so Git keeps the old versions, and a fixed name and sort order make them easy to compare.

Only hops with at least one of the reasons for this file in "Warnings" are listed. A hop with a decision in the input
file is always listed.

Stations are given by ID and user-facing name, as resolved by `Preprocessing.kt`. The first columns are those of the
input file, so that a row can be copied. `decision` and `comment` are those of the input file, and empty without a row
there. So an undecided row has to be filled in after copying: an empty decision is an error.

| Column | Content |
|---|---|
| `from_id` … `comment` | as in the input file |
| `reasons` | why the hop is listed, separated by spaces |
| `heuristic_decision` | `section` or `no-section`: what the heuristic would decide without the row for this hop, but with all others. Empty for `ignore`, and if `ignore` rows leave out all trips with the hop, because the heuristic never sees them. |
| `num_routes`, `trip_days`, `median_mins` | routes with this hop, their trip days and median travel time |
| `route_id`, `route`, `route_first_station`, `route_last_station` | the route with the most trip days on this hop: ID, short name without suffix, ends of its primary route span |
| `route_trip_days`, `route_median_mins` | trip days and median travel time of that route on this hop |
| `doubtful_trip_days`, `doubtful_median_mins`, `doubtful_route` | trip days, median travel time and main route (short name) of only the trips that cause the reasons, all reasons taken together; empty if there is no reason other than the manual ones |
| `filling_num_routes`, `filling_trip_days`, `filling_median_mins` | routes with trips that have a hop chain filling the hop, their trip days and median travel time |
| `filling_num_chains` | number of different hop chains filling the hop |
| `filling_route`, `filling_chain` | the hop chain filling the hop with the most trip days: short name of its main route, and its stations |
| `other_path`, `other_path_mins` | the path through the network, other than the line section of the hop, that matches the travel time of the hop best: its stations, and the sum of the median travel times of its line sections |

- Hops are sorted by trip days, most first, then by the names and IDs of their ends.
- The numbers of the hop and its main route include the trips left out by `ignore`, so that these decisions can still be
  checked. The filling columns don't, because the heuristic doesn't use the hop chains of these trips either.
- The doubt often comes from a few trips only. For example, the median between Frankfurt Süd and Frankfurt Hbf is 6
  minutes, but the reason `slow-hop` comes from the slow trips of RB58, which take 15.
- If `heuristic_decision` is `no-section`, the filling columns leave out the hop chains that all trip groups are too
  fast for. Otherwise, they count all of them.
- `other_path` is the best match among the paths that the hop fits, or else among those that are possible, or else among
  all paths searched.
- Hop chains are listed even if they contain doubtful hops themselves. If a trip runs A … B … Z, it shows that B is on a
  path from A to Z, however the hop from A to B is resolved. So hops can be decided in any order, without extra runs.
- `other_path` is needed for hops that no hop chain fills, for example those with the reason `unproven-section`. All
  paths that come into question are listed only in the output file for manual pathing.
- We start with medians only. Minimum and maximum can be added if the medians turn out not to be enough to decide.

## Manual decisions about pathing

The input file states which path the trips of a route take through the network, for the cases that the heuristic gets
wrong. The output file lists the cases where the heuristic has a hard time deciding, with one row for each path that
comes into question. To decide a case, copy the row of the right path to the input file. This doesn't change which line
sections exist.

The long-distance trains need this more, because their hops are longer and have more possible paths. The format is meant
to work for them as well: that is why a path can have several "via" stations.

One decision holds for all trips of a route with the hop, or for all routes with the hop. It can't tell apart the fast
and slow trips of the same route. If that turns out to be needed, a range of travel times can be added as optional
columns.

### Input file for pathing

`pipeline/data/manual/pathing-decisions.csv`, one row per hop and route. Without this file, the heuristic decides
everything.

| Column | Content |
|---|---|
| `from_id`, `from_name` | one end of the hop: station ID and user-facing name |
| `to_id`, `to_name` | the other end |
| `route` | short name of the route without the suffix of a variant; empty for all routes with the hop |
| `via_ids` | the path: IDs of one or more stations that it passes, in order from `from` to `to`, separated by spaces. Or `direct` for the line section of the hop itself. |
| `via_names` | the names of these stations, separated by " > "; empty for `direct` |
| `comment` | optional: the reason for the decision |

```csv
from_id,from_name,to_id,to_name,route,via_ids,via_names,comment
de:06412:912,Frankfurt (Main) Südbahnhof,de:06412:10,Frankfurt (Main) Hbf,RB58,direct,,
```

- A hop has no direction: the two ends can be given in either order, as long as the via stations have the same order.
  The decision holds for the trips in both directions.
- The route has no suffix ("RB61", not "RB61a"), because suffixes can change with new data. No agency is needed: routes
  with the same short name in the same region belong to one family, and in different regions the ends of the hop tell
  them apart.
- A row with a route takes precedence over a row for all routes.
- Everything after `comment` is ignored, so that whole rows of the output file can be copied.

### The via stations

The path is put together from the shortest paths, by the sum of the median travel times, from one end to the first via
station, from there to the next, and so on to the other end. No station is passed twice. The line section of the hop
itself, if there is one, is only used for `direct`.

Each part avoids the stations already passed and the via stations still to come. If there is no such path, the decision
is impossible, even if a longer first part would leave one. As each part is the shortest on its own, a single via
station can lead to an unexpected detour. A second one usually fixes that. The path is the same for the trips in both
directions.

The path doesn't have to be among the few candidates that the heuristic searches. So the input file can also give a
longer path that the output file doesn't list.

Giving some stations instead of the whole way keeps the file valid if a station is added or the network changes
somewhere along the path. In the data of 2026-12-29, one station was enough for 635 of the 667 paths in question that
are no line section, and two for 29 more.

### Effect of decisions about pathing

The decisions are applied in the trip pathing, after the line sections have been derived. For the trips with a decision,
the path is taken without looking at the travel time, and none of the doubts of the heuristic are reported. Only
`unproven-section` still is, because it asks whether the line section exists at all. The decision also holds for the
paths of the route spans.

If a decision is impossible, the paths are found as if there were no row: by the row for all routes, if there is one, or
else by the heuristic.

A decision never changes the travel time of a line section, which stays the median over all trips with the hop.

### Report on pathing

`pipeline/data/reports/pathing-doubts.csv`, one row per hop, route and path. It is committed, like the other reports.

A hop and route is listed if at least one of the reasons for this file in "Warnings" applies to some trips of the route.
Routes with the same short name that have the hop are taken together, as in the input file.

The rows are:

- the paths that the trips take now, by the heuristic or by a manual decision,
- the other paths that some of these trips fit. If they fit none, those that are possible, and if there are none either,
  all candidates searched.

If all routes with the hop should take the same path, one row is enough: copy it and empty its `route`. The output file
then has the routes without a row of their own together, also with an empty `route`.

For a decided case, the rows are the path decided and those that the heuristic would consider. If a decision gives no
path (`manual-unused` or `manual-impossible`), it has a row of its own with an empty `path`, after the paths taken
instead.

The first columns are those of the input file, so that a row can be copied as it is. For the path chosen there,
`via_ids`, `via_names` and `comment` are those of the input file. For all others, `comment` is empty and `via_ids` has
as few stations as possible to get exactly this path. Of those that would do, it has the one with the most trip days
stopping there, because it is the easiest to recognize.

| Column | Content |
|---|---|
| `from_id` … `comment` | as in the input file |
| `reasons` | why the hop and route is listed; the same in all its rows |
| `chosen_by` | `manual` or `heuristic` if some trips of the route take this path, otherwise empty |
| `trip_days`, `median_mins` | trip days and median travel time of the route on this hop |
| `doubtful_trip_days`, `doubtful_median_mins` | the same for only the trips that cause the reasons, all reasons taken together; for `mixed-paths`, those that take another path than most |
| `taken_trip_days`, `taken_median_mins` | the same for only the trips that take this path |
| `fit` | how the median of the trips that take this path, or else of the doubtful trips, or else of all, compares with it: `too-fast`, `rather-fast`, `fits`, `rather-slow` or `too-slow`; empty for the line section of the hop |
| `path_mins` | sum of the median travel times of the line sections along the path |
| `num_passed` | number of stations in between |
| `path` | the names of all stations of the path, separated by " > " |

- Hops are sorted by the trip days of all their routes, most first, then by the names and IDs of their ends. The routes
  of a hop are sorted by trip days, and their paths by `taken_trip_days`, then by how well they match the travel time.
- The first row of each hop and route is thus the path that most of its trips take now. Copying it confirms the
  heuristic.
- A decided case stays in the file with the reason `manual`, so that a decision can be checked after the network has
  changed.
- `via_ids` is empty if no stations give exactly this path. This happens if the path has a line section that is slower
  than another path between its ends, for example Göttingen – Arenshausen. Copying such a row is an error.
- With the data of 2026-12-29, there are 833 rows for 303 pairs of hop and route. 31 rows are the line section of the
  hop, and 5 have no `via_ids`. If that is too much, a column with an ambiguity score can be added, so that cases that
  are only somewhat ambiguous can be filtered out.

## Warnings

The `network` step reports everything about the regional network that looks doubtful. For each reported hop, the report
shows the median travel time and the trip days of everything involved.

### The three files

A warning goes to the file that belongs to the input file which can resolve it:

| Output file in `pipeline/data/reports/` | Resolved by, in `pipeline/data/manual/` | One row per | Format |
|---|---|---|---|
| `line-section-doubts.csv` | `line-section-decisions.csv` | hop | "Manual decisions about line sections" |
| `pathing-doubts.csv` | `pathing-decisions.csv` | hop, route and path | "Manual decisions about pathing" |
| `network-oddities.csv` | no input file | warning | see below |

**Order of work:** first the line sections, then the pathing. A missing line section often causes doubts about pathing
as well, so run `./gradlew network` again in between. The oddities can be read at any time.

Both files are sorted by the trip days of the hop, so start at the top. A doubt often comes from a few trips only: a low
number in `doubtful_trip_days` means that the case can wait.

**From one file to the other:** some warnings say that a hop has no good path through the network. The first question is
then whether its line section is missing. Once the input file has the decision `no-section` for the hop, that is
settled, and the remaining question is which path to take. So these warnings move from `line-section-doubts.csv` to
`pathing-doubts.csv`. They are marked with "→ pathing" below.

A hop can be in both files if it has reasons of both kinds. Trips with a manual decision about their path cause no more
warnings of the trip pathing, except those about the decision itself and `unproven-section`.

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
| `detour` → pathing | pathing | The path taken is much longer than the distance between the two ends as the crow flies. | A line section is missing, but the travel time fits a detour by chance. Can be real in the mountains or at a bay. |
| `unproven-section` | pathing | The network derivation made the hop a line section only because no hop chain fills it, and no trip group with the hop is at least rather fast for all other paths through the network. Not reported if there is no other path. | No single trip stops at all the stations in between, so the network derivation had nothing to compare with (Grunbach – Urbach). Real for many short hops, for example of trams. |
| `unused-section` | pathing | No trip takes a line section, because manual pathing sends all trips with its hop along another path. | The line section should not exist: decide `no-section`. |

- `unconnectable` doesn't move to the other file, because there is no path to choose from.
- `forced-reversal` is reported for each hop concerned that is no line section. The other candidates are those that the
  hop fits, or if it fits none, those that are possible, as for the choice of the path.
- The reasons found by the trip pathing are not reported for the trips with a hop left out by the 10-date rule, but only
  for main route spans with it.

### Pathing doubts

| Reason | Condition | Likely causes |
|---|---|---|
| `ambiguous-pathing` | Several paths are possible for some trips. If the hop is a line section, it is reported only for trips that fit another path and are clearly slower than the others, see "Why trips take the line section of their hop". | Lines that are about equally fast. On a line section: the train waits, or takes the other path after all. |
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

The format:

| Column | Content |
|---|---|
| `kind` | the kind of oddity |
| `stations` | the names of the stations it is about |
| `station_ids` | their IDs |
| `involved` | each sequence of stations involved, with the median travel times and trip days of its parts |

### Errors

These stop the run before anything is written, with a message on the console:

- a regional trip is suspiciously long (see `MAX_REGIONAL_TRIP_KM` in `RegionalTrips.kt`),
- an input file has mistakes (see "Checks when reading the input files").

The run also prints the number of warnings of each kind, and the number of trips left out by `ignore` rows.

### Evidence for the warnings

Evidence from the data of 2026-12-29:

- **`detour`:** a first try is a path more than twice as long as the crow flies, for hops of at least 3 km. This finds
  48 hops, and 18 of them have no other warning about the hop, although several look wrong, for example Dortmund-Mengede
  – Dortmund Hbf and Flughafen München – Freising. It is the only check that finds wrong results that look clear by
  their travel time.
- **`mixed-paths`:** 160 pairs of hop and route, 51 of them without another doubt about pathing. For example, RE55 takes
  three different paths between Frankfurt Süd and Frankfurt Hbf: through the tunnel, via Stadion and via Langen.
- **The kinds of reversals:** the paths use 70 line sections twice. For 53 of them, at least one of the trips has
  another candidate that avoids it.
- **`isolated-part`:** 7 parts, with 2 to 13 stations.
- **`unproven-section`:** 55 line sections, many of them one-minute hops of the trams in Karlsruhe and Heilbronn. Most
  of them would no longer be reported otherwise, because `ambiguous-pathing` is narrowed to clearly slower trips. For 51
  of them, all trip groups fit another path. The other 4 also have trips that are slower, which proves nothing
  (Göttingen – Arenshausen). If only trips that are too fast counted as evidence, it would be 81, with many real lines
  that are part of a triangle (Konz).

Considered, but left out for now:

- a direct line section beside a line with stops in between, which is now part of `parallel-lines` (7 of 14 cases). If a
  hop chain fills the hop, the network derivation has found the trips too fast for it, so there is no doubt. And lines
  end at junctions, so it would depend on whether there happens to be one in between.
- implausibly fast line sections, which would hint at wrong times or coordinates: there are none above 140 km/h.
- different station IDs close together: more than 100 pairs, mostly real neighbouring tram stops.

## Output files

The network and the routes on it are separate files, because they change for different reasons and the timetable will
later extend only the routes. Their formats are described in the KDoc of `NetworkFile` and `RoutesFile`. They say "node"
rather than "station", because junctions that are not stations will be added.
