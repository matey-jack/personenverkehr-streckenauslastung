# Manual pathing

## Rationale

A manual input file states which path the trips of a route take through the network, for the cases that the heuristic
gets wrong. The matching output file lists the cases where the heuristic has a hard time deciding, with one row for each
path that comes into question. To decide a case, copy the row of the right path to the input file.

This feature doesn't change which line sections exist. That is decided before, see
[feature-ambiguous-line-section.md](feature-ambiguous-line-section.md). So decide the line sections first: a missing line
section can make a case of pathing look doubtful, and adding it often settles the case.

All warnings, and which file they go to, are in [network-warnings.md](network-warnings.md).

## Scope

For now, only the regional network. The long-distance trains need this more, because their hops are longer and have more
possible paths. The format is meant to work for them as well: that is why a path can have several "via" stations.

One decision holds for all trips of a route with the hop, or for all routes with the hop. It can't tell apart the
fast and slow trips of the same route. If that turns out to be needed, a range of travel times can be added as optional
columns.

## Why trips take the line section of their hop

If a hop has a line section of its own, the heuristic sends all regional trips with this hop over it, however slow they are.
Only the input file can send them along another path.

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
the line section exists. That is reported as `unproven-section`, see [network-warnings.md](network-warnings.md).

Two limits of this rule:

- It says nothing about hops **without** a line section of their own. Regional trains often pass stations there without
  stopping, for example an RE on the line of an S-Bahn. This concerns about 1,700 hops, and the travel time decides.
- It doesn't hold for long-distance trains, which pass most stations without stopping, whichever path they take.

## Input file

`pipeline/data/manual/pathing-decisions.csv`, one row per hop and route. Without this file, the heuristic decides everything.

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

- A hop has no direction: the two ends can be given in either order, as long as the via stations have the same order. The
  decision holds for the trips in both directions.
- The route has no suffix ("RB61", not "RB61a"), because suffixes can change with new data. No agency is needed: routes with
  the same short name in the same region belong to one family, and in different regions the ends of the hop tell them apart.
- A row with a route takes precedence over a row for all routes.
- Everything after `comment` is ignored, so that whole rows of the output file can be copied.

### Meaning of "via"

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

### Checks when reading the file

Errors stop the run before anything is written. All of them are reported together:

- no `via_ids`. An empty one is not taken as a default, because it could also mean "not decided yet".
- a name that clearly doesn't belong to its station ID, as for the line sections. This includes the via stations, so there
  have to be as many names as IDs.
- a via station that is given twice or is an end of the hop.
- two rows for the same hop, in either direction, and the same route.
- a row without two different station IDs, or a missing column.

Problems that new data or another decision can cause are warnings in the output file instead: `manual-unused`,
`manual-redundant`, `manual-impossible` and `manual-too-fast`, see [network-warnings.md](network-warnings.md). If a decision
is impossible, the paths are found as if there were no row: by the row for all routes, if there is one, or else by the
heuristic.

### Effect of the decisions

The decisions are applied in the trip pathing (see [pipeline/spec.md](pipeline/spec.md), "Finding the path of a trip"),
after the line sections have been derived. For the trips with a decision, the path is taken without looking at the
travel time, and none of the doubts of the heuristic are reported. Only `unproven-section` still is, because it asks
whether the line section exists at all. The decision also holds for the paths of the route spans.

A decision never changes the travel time of a line section, which stays the median over all trips with the hop.

## Output file

`pipeline/data/reports/pathing-doubts.csv`, one row per hop, route and path. It is committed, like the other reports.

### Which paths are listed

A hop and route is listed if at least one of the reasons for this file in [network-warnings.md](network-warnings.md) applies
to some trips of the route. Routes with the same short name that have the hop are taken together, as in the input file.

The rows are:

- the paths that the trips take now, by the heuristic or by a manual decision,
- the other paths that some of these trips fit. If they fit none, those that are possible, and if there are none either,
  all candidates searched.

If all routes with the hop should take the same path, one row is enough: copy it and empty its `route`. The output file
then has the routes without a row of their own together, also with an empty `route`.

For a decided case, the rows are the path decided and those that the heuristic would consider. If a decision gives no
path (`manual-unused` or `manual-impossible`), it has a row of its own with an empty `path`, after the paths taken
instead.

### Columns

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

- Hops are sorted by the trip days of all their routes, most first, then by the names and IDs of their ends. The routes of a
  hop are sorted by trip days, and their paths by `taken_trip_days`, then by how well they match the travel time.
- The first row of each hop and route is thus the path that most of its trips take now. Copying it confirms the
  heuristic.
- A decided case stays in the file with the reason `manual`, so that a decision can be checked after the network has changed.
- `via_ids` is empty if no stations give exactly this path. This happens if the path has a line section that is slower
  than another path between its ends, for example Göttingen – Arenshausen. Copying such a row is an error.
- With the data of 2026-12-29, there are 833 rows for 303 pairs of hop and route. 31 rows are the line section of the hop,
  and 5 have no `via_ids`.
  If that is too much, a column with an ambiguity score can be added, so that cases that are only somewhat ambiguous can be
  filtered out.
