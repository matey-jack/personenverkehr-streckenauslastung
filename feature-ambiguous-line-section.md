# Data format for hop disambiguation

## Rationale

We want to regenerate the network graph from new GTFS data when that comes out.
We also want to regenerate when changing the derivation algorithms or one of their parameters.

In all those cases, we want to reuse any manual decisions that have been made for previous runs, while also surfacing
any new ambiguities. Therefore we separate:

- a file written by the network derivation run, listing the ambiguous hops it found and how each is currently resolved.
- a file written by the user, the "manual input file", which states how specific hops should be resolved.

## Scope of this increment

Only the regional network, and only one question per ambiguous hop: does it get a line section of its own? The possible
answers are:

- **section**: yes, the hop is a line section.
- **path**: no, its trips run along line sections defined by other hops.
- **ignore**: the trips with this hop are left out, because they are too unusual to derive a network from.

Which way a trip takes through the network is a separate question, and the input file has no say in it. For now, only a
heuristic decides that. Manual decisions will get an input file of their own, see
[feature-manual-pathing.md](feature-manual-pathing.md).

## Two heuristics

- The **section heuristic** decides for each hop whether it is a line section. It exists already and stays as it is (see
  [pipeline/spec.md](pipeline/spec.md), "Derivation from regional train data only"). The input file overrides it.
- The **path heuristic** then decides which way the trips take, separately for each stop pattern (the trips of a route with
  the same stops). It exists as well (see [pipeline/spec.md](pipeline/spec.md), "Finding the path of a trip"), but so far
  only for hops that are no line section: all others take their direct line section, however slow the trips are.

The path heuristic changes as follows, even without an input file:

- The direct line section of a hop, if there is one, is a candidate like the other ways. So a slow train can run along the
  stations of another line without stopping there, while a fast one takes the direct line.
- If the direct line section matches the travel time about as well as the best other way, it is taken, and this is not
  reported as a path ambiguity.
- If no way matches the travel time, the direct line section is taken if there is one, otherwise the shortest way as before.

Things to check when implementing this:

- Trains can be slow for other reasons, for example because they stand before a terminus (see
  [pipeline/gtfs_findings.md](pipeline/gtfs_findings.md)). So the paths that change have to be reviewed, and the
  heuristic may need to prefer the direct line section more strongly.
- A line section may now be on the path of no trip. So far, the `network` step fails in that case; it should give a
  warning instead.

## Terms

- A **filling trip** of a hop stops at both ends of the hop and at one or more stations in between.
- A **filling hop chain** is the part of a filling trip between the two ends of the hop.
- **Section ambiguity**: it is unclear whether a hop is a line section. This is what this document is about.
- **Path ambiguity**: a hop is no line section, but several ways along existing line sections match its travel time.
  This is left to the path heuristic, but it can be a sign that a line section is missing (see the example below).

## Example

RB58 and several RE routes run non-stop between Frankfurt Süd and Frankfurt Hbf. The S-Bahn stops in between, in the
tunnel, and takes about as long. So the section heuristic drops the direct hop, the direct line is missing in the network, and
the trains are routed through the S-Bahn tunnel, RB58 even via Offenbach. The decision `section` for this hop adds the
missing line, and the path heuristic can then choose it.

## Input file

`pipeline/data/manual/resolved-hops.csv`, one row per hop:

| Column | Content |
|---|---|
| `from_id`, `from_name` | one end of the hop: station ID and user-facing name |
| `to_id`, `to_name` | the other end |
| `decision` | `section`, `path` or `ignore` |
| `comment` | optional: the reason for the decision |

```csv
from_id,from_name,to_id,to_name,decision,comment
de:06412:912,Frankfurt (Main) Südbahnhof,de:06412:10,Frankfurt (Main) Hbf,section,direct line beside the S-Bahn tunnel
```

- A hop has no direction: the two ends can be given in either order.
- There is no column for a route, because a line section exists for all routes or for none.

### Checks when reading the file

Errors, which stop the run before anything is written:

- an unknown or empty `decision`. An empty one is not taken as a default, because it could also mean "not decided yet".
- a name that clearly doesn't belong to its station ID. The comparison is lenient (upper and lower case, punctuation,
  additions like "Bahnhof" or "Bf"). This catches a wrongly copied ID, which would otherwise be easy to misread.
- two rows for the same hop, in either direction.

Warnings, because new GTFS data can cause them:

- no trip has the hop anymore. This includes station IDs that are no longer in the data.
- the decision is the same as that of the section heuristic, so the row may no longer be needed.

### Effect of the decisions

| Row for the hop | Line section? | Trips with the hop |
|---|---|---|
| none | the section heuristic decides, as without the file. This is the case for nearly all hops, and creates almost all of the network. | the path heuristic decides |
| `section` | yes | the path heuristic decides, with the new line section as a candidate |
| `path` | no, even if the section heuristic would make it one | the path heuristic decides (with no direct line section available)|
| `ignore` | no | left out |

The steps are:

1. **Leave out the trips of `ignore` rows**, of all routes and with all their hops, not just the ambiguous one. So they are
   no filling trips for other hops either, and count neither for coverage nor for route spans in the data of the
   frontend. Other steps, like the hub stations page, still include them.
2. **Find the line sections**: by the input file for the hops with a row, by the section heuristic for all others. A
   `section` row overrides both the rule for filling hop chains and the 10-date rule. The line sections are then joined to
   lines.
3. **Find the paths** of the trips with the path heuristic. If there is no way for a hop, for example after a `path` row, it
   is reported as unconnectable.

## Output file

`pipeline/data/reports/found-ambiguities.csv`, one row per hop. The name has no date or counter: the file is committed like
the other reports, so Git keeps the old versions, and a fixed name and sort order make them easy to compare.

### Which hops are listed

By the definition in [spec.md](spec.md), about 2,600 hops skip a station, but most of them are clear. Only hops with at 
least one of these reasons are listed:

| `reasons` | Meaning | Section heuristic |
|---|---|---|
| `inconsistent-hop-chains` | there are filling hop chains, but all take too long | section |
| `slow-trips` | the hop is a line section, but the path heuristic sends some of its trips another way | any |
| `faster-hop-chain` | a filling hop chain is faster than the hop | path |
| `path-ambiguity` | the hop is no line section, and several ways match the travel time of some trips about equally well | path, or any if there is a `path` row |
| `detour` | the hop is no line section, and no way matches the travel time of some trips | path, or any if there is a `path` row |
| `manual` | the input file has a decision for this hop | any |

All but `slow-trips` and `manual` already exist as warnings. In the current data they concern about 150 hops, 132 of them
for path ambiguity. How many `slow-trips` adds is not known yet.

### Columns

Stations are given by ID and user-facing name, as resolved by `Preprocessing.kt`. The first four columns have the same names
as in the input file, so that they can be copied over.

| Column | Content |
|---|---|
| `from_id`, `from_name`, `to_id`, `to_name` | the ends of the hop |
| `reasons` | why the hop is listed, see above |
| `heuristic_decision` | `section` or `path`: what the section heuristic decides without the input file |
| `manual_decision` | the decision from the input file, empty if there is none |
| `num_routes`, `trip_days`, `median_mins` | routes with this hop, their trip days and median travel time |
| `route_id`, `route`, `route_first_station`, `route_last_station` | the route with the most trip days on this hop: ID, short name without suffix, ends of its primary route span |
| `route_trip_days`, `route_median_mins` | trip days and median travel time of that route on this hop |
| `slow_routes` | for `slow-trips`: short names of the routes sent another way, with their median travel times |
| `filling_num_routes`, `filling_trip_days`, `filling_median_mins` | routes with filling trips, their trip days and median travel time |
| `filling_num_chains` | number of different filling hop chains |
| `filling_route`, `filling_chain` | the filling hop chain with the most trip days: short name of its main route, and its stations |

- Hops are sorted by trip days, most first, then by the names and IDs of their ends.
- The numbers include the trips left out by `ignore`, so that these decisions can still be checked.
- For a hop dropped by the section heuristic, the filling columns count only consistent filling hop chains. For a line section, they
  count all of them.
- Filling hop chains are listed even if they contain ambiguous hops themselves. If a trip runs A … B … Z, it shows that B is on a way
  from A to Z, however the hop from A to B is resolved. So hops can be decided in any order, without extra runs.
- We start with medians only. Minimum and maximum can be added if the medians turn out not to be enough to decide.
