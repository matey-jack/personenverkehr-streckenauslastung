# Data format for resolving ambiguous line sections

## Rationale

We want to regenerate the network graph from new GTFS data when that comes out.
We also want to regenerate when changing the derivation algorithms or one of their parameters.

In all those cases, we want to reuse any manual decisions that have been made for previous runs, while also surfacing
any new ambiguities. Therefore, we separate:

- a file written by the network derivation run, listing the doubtful hops it found and how each is currently resolved.
- a file written by the user, the "manual input file", which states how specific hops should be resolved.

To resolve a hop, copy its row from the first file to the second and fill in the decision. All warnings, and which file they go
to, are in [network-warnings.md](network-warnings.md).

## Scope of this increment

Only the regional network, and only one question per hop: does it get a line section of its own? The possible
answers are:

- **section**: yes, the hop is a line section.
- **no-section**: no, its trips run along line sections defined by other hops.
- **ignore**: the trips with this hop are left out, because they are too unusual to derive a network from.

Which path a trip takes through the network is a separate question, and this input file has no say in it. It has an
input and an output file of its own, see [feature-manual-pathing.md](feature-manual-pathing.md). The line sections
should be decided first, because the possible paths depend on them.

## Relation to the heuristics

The heuristics are described in [pipeline/spec.md](pipeline/spec.md), "Derivation from regional train data only", with
the verdicts used here:

- The **network derivation** decides for each hop whether it is a line section. The input file overrides it.
- The **trip pathing** decides which path each trip group takes: the direct line section if there is one, otherwise the
  path that matches its travel time best. The input file has no say in it, except that it changes which line sections
  there are.

The two kinds of ambiguity are defined in [spec.md](spec.md), "Building the network graph from the timetable data". This
document is about the **ambiguous line section**. **Ambiguous pathing** is left to the trip pathing, but it can be a
sign that a line section is missing.

## Example

RB58 and several RE routes run non-stop between Frankfurt Süd and Frankfurt Hbf, most of them in 5 to 7 minutes. The
S-Bahn stops 5 times in between, in the tunnel, and takes 10 minutes. That is a normal saving for trains that don't stop, so
the network derivation finds that they fit the existing line and makes no line section. The direct line is missing in
the network, and the trains are routed through the S-Bahn tunnel or on a detour via Stadion. The decision `section` for
this hop adds the missing line, and the trip pathing sends these trains over it.

This hop is listed in the output file only by luck: the slow trips of RB58 take 12 to 15 minutes, which is too slow for the
tunnel (`slow-hop`). The fast trains alone would give no reason for doubt. So the input file is not only for hops in the output
file: some wrong decisions look clear to the heuristic.

The slow trips of RB58 take the new line section as well, unless a row for [manual pathing](feature-manual-pathing.md) sends
them along another path.

## Input file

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

### Checks when reading the file

Errors stop the run before anything is written. All of them are reported together:

- an unknown or empty `decision`. An empty one is not taken as a default, because it could also mean "not decided yet".
- a name that clearly doesn't belong to its station ID. The comparison is lenient (upper and lower case, punctuation,
  additions like "Bahnhof" or "Bf"). This catches a wrongly copied ID, which would otherwise be easy to misread.
- two rows for the same hop, in either direction.
- a row without two different station IDs, or a missing column.

An ID that is not in the data has no name to compare with, so it is no error. Problems that new data or another decision can cause are warnings in the output file instead: `manual-unused` and
`manual-redundant`, see [network-warnings.md](network-warnings.md).

### Effect of the decisions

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
3. **Find the paths** of the trips with the heuristic and the input file for manual pathing. If there is no path
   for a hop, for example after a `no-section` row, it is reported as unconnectable.

## Output file

`pipeline/data/reports/line-section-doubts.csv`, one row per hop. The name has no date or counter: the file is committed like
the other reports, so Git keeps the old versions, and a fixed name and sort order make them easy to compare.

Only hops with at least one of the reasons for this file in [network-warnings.md](network-warnings.md) are listed. A hop with a
decision in the input file is always listed.

### Columns

Stations are given by ID and user-facing name, as resolved by `Preprocessing.kt`. The first columns are those of the input
file, so that a row can be copied. `decision` and `comment` are those of the input file, and empty without a row there. So
an undecided row has to be filled in after copying: an empty decision is an error.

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
- The doubt often comes from a few trips only. For example, the median between Frankfurt Süd and Frankfurt Hbf is 6 minutes,
  but the reason `slow-hop` comes from the slow trips of RB58, which take 15.
- If `heuristic_decision` is `no-section`, the filling columns leave out the hop chains that all trip groups are too
  fast for. Otherwise, they count all of them.
- `other_path` is the best match among the paths that the hop fits, or else among those that are possible, or else among
  all paths searched.
- Hop chains are listed even if they contain doubtful hops themselves. If a trip runs A … B … Z, it shows that B is on a
  path from A to Z, however the hop from A to B is resolved. So hops can be decided in any order, without extra runs.
- `other_path` is needed for hops that no hop chain fills, for example those with the reason `unproven-section`. All
  paths that come into question are listed only in the output file for manual pathing.
- We start with medians only. Minimum and maximum can be added if the medians turn out not to be enough to decide.
