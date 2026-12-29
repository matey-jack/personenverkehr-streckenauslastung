# Warnings of the network derivation

The `network` step of the pipeline reports everything about the regional network that looks doubtful. This document lists
all these warnings, what causes them and which file they go to. The algorithms that find them are described in
[pipeline/spec.md](pipeline/spec.md), "Derivation from regional train data only".

## The three files

A warning goes to the file that belongs to the input file which can resolve it:

| Output file in `pipeline/data/reports/` | Resolved by, in `pipeline/data/manual/` | One row per | Format |
|---|---|---|---|
| `line-section-doubts.csv` | `line-section-decisions.csv` | hop | [feature-ambiguous-line-section.md](feature-ambiguous-line-section.md) |
| `pathing-doubts.csv` | `pathing-decisions.csv` | hop, route and path | [feature-manual-pathing.md](feature-manual-pathing.md) |
| `network-oddities.csv` | no input file | warning | see below |

**Order of work:** first the line sections, then the pathing. A missing line section often causes doubts about pathing as
well, so run `./gradlew network` again in between. The oddities can be read at any time.

Both files are sorted by the trip days of the hop, so start at the top. A doubt often comes from a few trips only: a low
number in `doubtful_trip_days` means that the case can wait.

**From one file to the other:** some warnings say that a hop has no good path through the network. The first question is
then whether its line section is missing. Once the input file has the decision `no-section` for the hop, that is
settled, and the remaining question is which path to take. So these warnings move from `line-section-doubts.csv` to
`pathing-doubts.csv`. They are marked with "→ pathing" below.

A hop can be in both files if it has reasons of both kinds. Trips with a manual decision about their path cause no more
warnings of the trip pathing, except those about the decision itself and `unproven-section`.

## Line section doubts

| Reason | Found by | Status | Condition | Likely causes |
|---|---|---|---|---|
| `rather-fast` | derivation | existing | Ambiguous line section: some trips are rather fast for a hop chain, and fit none. | A fast train on the existing line, or a shorter line of its own. |
| `rather-slow` | derivation | existing | Ambiguous line section: some trips are rather slow for a hop chain, and fit none. | A slow train on the existing line, or a longer or slower line of its own. |
| `slow-hop` | derivation | existing | The verdict "inconsistent" counts: trains with fewer stops are much slower than those with more. | The train waits on the way, for example for a crossing train or before a last station. Or it takes a longer line where no train stops. |
| `unconnectable` | pathing | existing | A hop has no candidate. | The 10-date rule left out the hop, or a manual decision `no-section` forbids its line section. |
| `no-fast-path` → pathing | pathing | existing | The hop is too fast for all candidates. | The line section is missing, because these trips don't meet the 10-date rule or a manual decision forbids it. |
| `no-matching-path` → pathing | pathing | existing | The hop is too fast for some candidates and too slow for all others. | The right path is missing in the network or not among the candidates searched. |
| `forced-reversal` → pathing | pathing | existing | The path of a trip uses a line section twice, and no other candidate of the hops concerned avoids it. | A line section is missing, or one made from a non-stop hop sends the path back over a stop (Urbach – Schorndorf). |
| `detour` → pathing | pathing | existing | The path taken is much longer than the distance between the two ends as the crow flies. | A line section is missing, but the travel time fits a detour by chance. Can be real in the mountains or at a bay. |
| `unproven-section` | pathing | existing | The network derivation made the hop a line section only because no hop chain fills it, and no trip group with the hop is at least rather fast for all other paths through the network. Not reported if there is no other path. | No single trip stops at all the stations in between, so the network derivation had nothing to compare with (Grunbach – Urbach). Real for many short hops, for example of trams. |
| `unused-section` | pathing | existing | No trip takes a line section, because manual pathing sends all trips with its hop along another path. | The line section should not exist: decide `no-section`. |

- `unconnectable` doesn't move to the other file, because there is no path to choose from.
- `forced-reversal` is reported for each hop concerned that is no line section. The other candidates are those that the hop
  fits, or if it fits none, those that are possible, as for the choice of the path.
- The reasons found by the trip pathing are not reported for the trips with a hop left out by the 10-date rule, but only
  for main route spans with it.

## Pathing doubts

| Reason | Status | Condition | Likely causes |
|---|---|---|---|
| `ambiguous-pathing` | existing | Several paths are possible for some trips. If the hop is a line section, it is reported only for trips that fit another path and are clearly slower than the others, see [feature-manual-pathing.md](feature-manual-pathing.md), "Why trips take the line section of their hop". | Lines that are about equally fast. On a line section: the train waits, or takes the other path after all. |
| `no-slow-path` | existing | The hop is too slow for all candidates. | The train waits on the way, or the longer path it takes is not among the few candidates searched. The input file can give that path. |
| `avoidable-reversal` | existing | The path of a trip uses a line section twice, but another candidate of a hop concerned avoids it. | The heuristic chose the wrong path, because it looks at each hop on its own. Or the train really turns around. |
| `mixed-paths` | existing | Trips of the same route take different paths over the same hop. | Small differences in travel time send some trips along another path. Or some trips really take a diversion. |
| the reasons marked "→ pathing" above | | The hop has the decision `no-section` in `line-section-decisions.csv`. | See above. |

All of them are found by the trip pathing, and are reported per hop and route.

## Warnings about manual decisions

These are in the output file that belongs to the input file with the decision. A decision that no trip needs anymore still gets
a row, with the columns for numbers left empty.

| Reason | Files | Status | Condition | What to do |
|---|---|---|---|---|
| `manual` | both | existing | There is a decision. This is no warning, but keeps the decision visible. | Nothing. |
| `manual-unused` | both | existing | No trip has the hop (of this route), for example because a station ID is no longer in the data, or because `ignore` rows leave out all these trips. An `ignore` row itself is unused only if there is no such trip in the data. | Remove or correct the row. |
| `manual-redundant` | both | existing | The heuristic would decide the same and have no doubt about it. For pathing: without the row, all trips would take the same path without a doubt, also if there is a row for all routes. | The row can be removed. |
| `manual-impossible` | pathing | existing | There is no such path: a via station is not in the network or can't be reached without passing a station twice, or the path is `direct`, but the hop is no line section. The heuristic decides instead. | Correct the row, or add the line section. |
| `manual-too-fast` | pathing | existing | Some trips are too fast for the path given. | Check the row: these trips can't have run along this path. |

- A decision that agrees with a heuristic in doubt is not redundant: it confirms the result, for example `no-section`
  for a hop with `rather-slow`.
- The other reasons are still listed beside the decision. Only the doubts of the trip pathing depend on the network with
  the decision.
- `ignore` is never redundant.
- There is no warning for trips that are too slow for the path given, because a slow train may just be waiting.

## Oddities

Neither input file can resolve these. They hint at errors in the data or are real.

| Kind | Status | Condition | Likely causes |
|---|---|---|---|
| `parallel-lines` | existing | Two or more lines connect the same two stations, and none of them is a single line section. | Often duplicate station IDs, see [pipeline/gtfs_findings.md](pipeline/gtfs_findings.md). Can be real. |
| `loop` | existing | The two ends of a line are the same junction. | A missing line section, or a station split into two IDs. Can be real (a balloon loop). |
| `ring` | existing | A closed chain of stopping stations has no junction, so it doesn't touch the rest of the network, and its start is arbitrary. | As for a loop. Can be real (an isolated circular line). Berlin's Ringbahn is no ring: several junctions split it into plain lines. |
| `repeated-section` | existing | A trip uses a line section twice, and both hops are line sections: it stops at A, B and A again. | Usually real: the train serves a branch and comes back. |
| `isolated-part` | existing | A part of the network is not connected to the rest. | A station split into two IDs, or a hop left out by the 10-date rule. Can be real (narrow-gauge railways, lines abroad). |

Station errors found this way are fixed in `stationParts` in `Preprocessing.kt`.

The format:

| Column | Content |
|---|---|
| `kind` | the kind of oddity |
| `stations` | the names of the stations it is about |
| `station_ids` | their IDs |
| `involved` | each sequence of stations involved, with the median travel times and trip days of its parts |

## Errors

These stop the run before anything is written, with a message on the console:

- a regional trip is suspiciously long (existing, see `MAX_REGIONAL_TRIP_KM` in `RegionalTrips.kt`),
- an input file has mistakes (see "Checks when reading the file" in the documents of the two features).

The run also prints the number of warnings of each kind, and the number of trips left out by `ignore` rows.

## Notes on the new checks

Evidence from the data of 2026-12-29:

- **`detour`:** a first try is a path more than twice as long as the crow flies, for hops of at least 3 km. This finds
  48 hops, and 18 of them have no other warning about the hop, although several look wrong, for example Dortmund-Mengede
  – Dortmund Hbf and Flughafen München – Freising. It is the only check that finds wrong results that look clear by
  their travel time.
- **`mixed-paths`:** 160 pairs of hop and route, 51 of them without another doubt about pathing. For example, RE55 takes
  three different paths between Frankfurt Süd and Frankfurt Hbf: through the tunnel, via Stadion and via Langen.
- **The kinds of reversals:** the paths use 70 line sections twice. For 53 of them, at least one of the trips has another
  candidate that avoids it.
- **`isolated-part`:** 7 parts, with 2 to 13 stations.
- **`unproven-section`:** 55 line sections, many of them one-minute hops of the trams in Karlsruhe and Heilbronn. Most of them
  would no longer be reported otherwise, because `ambiguous-pathing` is narrowed to clearly slower trips. For 51 of them, all
  trip groups fit another path. The other 4 also have trips that are slower, which proves nothing (Göttingen –
  Arenshausen). If only trips that are too fast counted as evidence, it would be 81, with many real lines that are part
  of a triangle (Konz).

Considered, but left out for now:

- a direct line section beside a line with stops in between, which is now part of `parallel-lines` (7 of 14 cases). If a hop
  chain fills the hop, the network derivation has found the trips too fast for it, so there is no doubt. And lines end
  at junctions, so it would depend on whether there happens to be one in between.
- implausibly fast line sections, which would hint at wrong times or coordinates: there are none above 140 km/h.
- different station IDs close together: more than 100 pairs, mostly real neighbouring tram stops.
