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
- **path**: no, its trips run along existing line sections.
- **ignore**: the trips with this hop are left out, because they are too unusual to derive a network from.

Choosing manually *which* existing line sections a trip takes will be done later, together with the long-distance trains,
which need it more. For now, all paths are found by the existing heuristics (see
[pipeline/spec.md](pipeline/spec.md), "Finding the path of a trip").

## Terms

- A **filling trip** of a hop stops at both ends of the hop and at one or more stations in between.
- A **filling hop chain** is the part of a filling trip between the two ends of the hop.
- **Section ambiguity**: it is unclear whether a hop is a line section. This is what this document is about.
- **Path ambiguity**: a hop is no line section, but several ways along existing line sections match its travel time.
  This is left to the heuristics for now, but it can be a sign that a line section is missing (see the example below).

## Example

RB58 and several RE routes run non-stop between Frankfurt Süd and Frankfurt Hbf. The S-Bahn stops in between, in the
tunnel, and takes about as long. So the heuristic drops the direct hop, the direct line is missing in the network, and
the trains are routed through the S-Bahn tunnel, RB58 even via Offenbach. The decision `section` for this hop adds the
missing line.

## Input file

`pipeline/data/manual/resolved-hops.csv`, one row per decision:

| Column | Content |
|---|---|
| `from_id`, `from_name` | one end of the hop: station ID and user-facing name |
| `to_id`, `to_name` | the other end |
| `route` | optional: short name of the route the decision is for |
| `decision` | `section`, `path` or `ignore` |
| `comment` | optional: the reason for the decision |

```csv
from_id,from_name,to_id,to_name,route,decision,comment
de:06412:912,Frankfurt (Main) Südbahnhof,de:06412:10,Frankfurt (Main) Hbf,,section,direct line beside the S-Bahn tunnel
```

- A hop has no direction: the two ends can be given in either order.
- `route` is the short name after the fixes of `Preprocessing.kt`, but without the suffix of a variant ("RB61", not
  "RB61a"), because suffixes can change with new data. It applies to all routes of that name which have the hop. No agency
  is needed: routes with the same short name in the same region belong to one family, and in different regions the ends of
  the hop tell them apart.
- The route field only matters for removing trips and for pathing a route via the filling hop chain, since adding a 
  line section adds it globally to the network. (This way, we can give pathing hints before adding the pathing input 
  file.)
- A row without a route applies to all routes that have no row of their own for this hop.

### Checks when reading the file

Errors, which stop the run before anything is written:

- an unknown or empty `decision`. An empty one is not taken as a default, because it could also mean "not decided yet".
- a name that clearly doesn't belong to its station ID. The comparison is lenient (upper and lower case, punctuation,
  additions like "Bahnhof" or "Bf"). This catches a wrongly copied ID, which would otherwise be easy to misread.
- two rows for the same hop and route.

Warnings, because new GTFS data can cause them:

- no trip has the hop anymore, or none of the given route. This includes station IDs that are no longer in the data.
- the decision is the same as that of the heuristic, so the row may no longer be needed.

### Effect of the decisions

The main purpose of the file is to decide whether a hop is a line section. Which routes take that section is secondary:
the heuristic can find that out, or the pathing input file that we add later. So for the line sections, there are three cases:

| The hop has | Line section? |
|---|---|
| no row in the file | the heuristic decides, as without the file. This is the case for nearly all hops, and creates almost all of the network. |
| at least one `section` row, with or without a route | yes |
| only `path` or `ignore` rows, with or without a route | no, even if the heuristic would make it one |

The last case means that a `path` or `ignore` row for a single route also decides for all other routes with this hop. To
keep the line section for them, add a `section` row as well.

The decisions are applied in this order:

1. **ignore**: the trips are left out of the `network` step entirely, with all their hops and not just the ambiguous one.
   So they are no filling trips for other hops either, and count neither for coverage nor for route spans in the data
   of the frontend. Other steps, like the hub stations page, still include them.
2. **section**: the hop becomes a line section, before the line sections are joined to lines. This overrides both the 
   rule for filling hop chains and the 10-date rule.
   A hop that has only other rows becomes no line section, see the table above.

3. **path**: when finding the path of these trips, the direct line section of the hop is not used, even if there is 
   one. If no other way exists, the hop is reported as unconnectable.

If a direct line section is added for a hop, all trips with the hop in routes not explicitly mentioned in the file, 
continue to use the travel-time heuristic to route via this section or not. Using the `path` or `section` decisions 
with specific routes can override this per route.

## Output file

`pipeline/data/reports/found-ambiguities.csv`, one row per hop. The name has no date or counter: the file is committed like
the other reports, so Git keeps the old versions, and a fixed name and sort order make them easy to compare.

### Which hops are listed

By the definition in [spec.md](spec.md), about 2,600 hops skip a station, but most of them are clear. Only hops with at 
least one of these reasons are listed:

| `reasons` | Meaning | Heuristic decision |
|---|---|---|
| `inconsistent-hop-chains` | there are filling hop chains, but all take too long | section |
| `slow-trips` | for the trips of some route, a filling hop chain would be consistent with their travel time | section |
| `faster-hop-chain` | a filling hop chain is faster than the hop | path |
| `path-ambiguity` | several ways match the travel time about equally well | path |
| `detour` | no way matches the travel time | path |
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
| `heuristic_decision` | `section` or `path`: what the heuristic decides without `section` and `path` rows |
| `manual_decisions` | decisions from the input file, such as `section` or `RB58: path`; empty if there are none |
| `num_routes`, `trip_days`, `median_mins` | routes with this hop, their trip days and median travel time |
| `route_id`, `route`, `route_first_station`, `route_last_station` | the route with the most trip days on this hop: ID, short name without suffix, ends of its primary route span |
| `route_trip_days`, `route_median_mins` | trip days and median travel time of that route on this hop |
| `slow_routes` | for `slow-trips`: short names and median travel times of these routes |
| `filling_num_routes`, `filling_trip_days`, `filling_median_mins` | routes with filling trips, their trip days and median travel time |
| `filling_num_chains` | number of different filling hop chains |
| `filling_route`, `filling_chain` | the filling hop chain with the most trip days: short name of its main route, and its stations |

- Hops are sorted by trip days, most first, then by the names and IDs of their ends.
- For a hop dropped by the heuristic, the filling columns count only consistent filling hop chains. For a line section, they
  count all of them.
- Filling hop chains are listed even if they contain ambiguous hops themselves. If a trip runs A … B … Z, it shows that B is on a way
  from A to Z, however the hop from A to B is resolved. So hops can be decided in any order, without extra runs.
- We start with medians only. Minimum and maximum can be added if the medians turn out not to be enough to decide.
