# Network Merging

It's practical to derive long-distance and regional networks separately, because almost all of the network's line 
segments correspond to actual hops of regional train trips, whereas hops of long-distance trains often use via stations 
that are not revealed directly by a filling hop chain.

The application is going to have one full network for both regional and long-distance trains, but we keep two separate
views of it. Each shows only its own routes. The terms are defined in [Domain.md](Domain.md), "Merging the networks".

TODO: our general approach of deriving two networks and then merging them has a big advantage that both intermediate 
networks can be viewed by themselves, but it has the disadvantage that some hops in the abstract network get pathed to 
completed absurd paths. This can later introduce errors that we otherwise wouldn't have. We should therefore have a 
serious think about other ways to get to the same end result! After all, our frontend behavior for long-distance and 
regional networks does not depend on its historic origins and can be kept and even improved using the full network 
only!

## The two views

The **long-distance view** shows:
 - all view sections, whether they stand for a regional path (most of them) or are long-distance-only.
 - all stations where long-distance trips stop.
 - the promoted stations and the pure junctions, each drawn differently from stations where trips stop. 
   For example, trains from and to the four Frankfurt stations towards the south join at Frankfurt Stadion or Louisa 
   (Hbf and Süd) or later at Zeppelinheim and Neu-Isenburg (the former joining with Flughafen). 

For debugging, it also shows the origin of line sections and nodes, either in how they are drawn or in the tooltips.

The long-distance view replaces the graph of the abstract network, which is then no longer shown. What became of an
abstract line section can be hard to see, if it was divided into several view sections. So the tooltip of a view section
lists the abstract line sections that run over it, and the mapping report shows the view sections of each abstract one.

The **regional view** shows all lines and nodes of the full network, but only in a regional excerpt, chosen as now.
 - Long-distance-only lines are dashed. These are only a few, like Kassel–Fulda, Stuttgart–Mannheim, Frankfurt–Köln.
   High-speed lines carrying regional traffic, such as Stuttgart–Ulm or Erfurt–Coburg–Bamberg, are in the regional
   network anyway. (But a direct section Erfurt–Bamberg, bypassing Coburg, should probably be added.)
 - A station that isn't in the regional network can only be on long-distance-only lines, because no mapping leads to it.
   In Germany, there are just two: `Limburg Süd` and the border point `Flensburg [Grenze]`.

## Correspondence between the networks

Basically, almost all line sections of the long-distance network correspond to a path in the regional network. Those 
paths need to be found and their mapping stored, so that the long-distance trips can be associated with those regional 
lines and shown in the timetables.
We use a modified travel time heuristic (accounting for higher speed of long-distance trains) to decide whether a
long-distance line section maps to a regional path or is a new section in the full network.

Additionally and importantly, the basic long-distance network derived just from GTFS trip hops is missing some line 
sections that also correspond to paths in the regional network. (Or sometimes even just hops or hop chains or lines in 
that network.) How those missing line sections are found is described in "The algorithm".

## Data model

Everything is stored in terms of the full network, and the long-distance view is computed from that:

| Data | Content |
|---|---|
| **abstract network** | As derived now, in a file of its own. The merging only reads it. TODO: is it actually useful to write this out if we don't have any viewer for this anymore? If we want to keep it, let's maybe use parquet instead of JSON.|
| **full network** | Everything from the regional network, the long-distance-only line sections with their stations, and later the manually defined subnetworks. Each node and line section has its origin. |
| **mappings** | For each abstract line section, a path in the full network and a status: clear, doubtful or manual. For a long-distance-only line section, the path is just this one. |
| **paths of the hops** | For each hop of a trip group, a path in the full network, and where it comes from: a mapping, the long-distance view, a search in the full network, or a manual decision. The timetables use these paths. |
| **long-distance view** | Its nodes and view sections, each with its path in the full network. It has no information of its own. |

All of them use the same station IDs.

### Deriving the long-distance view

The input is a set of paths in the full network, and nothing else:

1. Take all nodes and line sections that these paths use.
2. The nodes of the view are the stations where long-distance trips stop, and all others where at least three of these
   line sections meet. The latter are promoted stations, or pure junctions.
3. Everything between two neighbouring nodes becomes one view section.

The travel time of a view section is that of the hop between its ends, if there is an abstract line section with the same
path. Otherwise, it is the sum over its line sections in the full network, see "Travel times in the full network".
TODO: since long-distance trips are usually faster we might need to take the time of the long-distance hop and pro-rate 
it using data from the underlying path. We should also take into account where this data comes from: if part of the 
path is used by another long-distance trip, that value should be prioritized and the other part of the path just 
assigned the remaining time.

also TODO: clarify how this travel time rule interacts with "Travel times in the full network". Maybe the latter 
section just needs to move up: we need the full network to put the view on it!

### Promoted stations and pure junctions

In both, no long-distance trip stops, so neither counts as a station in between when a hop is compared with a path. They
differ in how we know in which directions trains can run, for example that none can run from one branch to the other:

- **Promoted station:** a path can go from one line section to another if the path of a regional trip or a mapping does.
  The mappings alone aren't enough: none goes from Frankfurt Hbf via Frankfurt Stadion towards Mannheim, but regional
  trains do.
- **Pure junction:** the manual input tells the directions, see [LongDistanceNetwork.md](LongDistanceNetwork.md),
  "Manually added junctions".

### Travel times in the full network

To compare long-distance hops with paths in the full network, its line sections need travel times of long-distance trains:

- Where mappings use a line section, the time of each abstract line section is divided among its path, in proportion to
  the regional travel times. If there are several, the median is taken, weighted by trip days.
- Elsewhere, the time is estimated from the regional one, which is longer because of the stops.

## The algorithm

The steps are those in [Domain.md](Domain.md), "Merging the networks". The details:

**Mapping (step 2).** The candidates are paths in the regional network, compared by travel time.

- If the fast trips are too fast for all of them, or a station is missing there, a long-distance-only line section is added
  to the full network. The median isn't enough for this: because of a closure, that of Ingolstadt – Nürnberg fits the path
  via Treuchtlingen. (The right path via Allersberg and Kinding is missing in the regional network, also because of the
  closure.)
- A new parallel section can't be mapped to a path along the hop chains that it is parallel to.
- In all other cases, the best path is taken, and reported if it is doubtful.

**Pathing the other hops (step 4).** A hop with an abstract line section takes its mapping. All others are first pathed
in the long-distance view. It has few parallel lines, so there are fewer ambiguous cases than in the full network. But it
only has lines that some mapping uses. So mapping can reveal a shorter section on a known line, such as Ansbach –
Treuchtlingen, but never a line that is new to long-distance trains.

If the view has no path that fits, or only a detour, the full network is searched. Without limits, this does more harm than
good, so:

- Line sections that no mapping uses count as longer, so that a path leaves the known lines only where it has to.
- The path found is only taken if it is clearly shorter than the one in the view, and fits the travel time at least as
  well.
- All hops are searched in the same state of the network. So the result doesn't depend on their order, and a line found for
  one hop doesn't attract the trips of others. The report lists the hops for which a line was added.

Manual decisions override the mappings and the paths. If possible, those about mappings have the same format as those about
pathing.

Not solved: a wrong path in the view that fits the travel time and is no detour isn't noticed. In the trial, this happens
to Frankfurt Hbf – Mannheim, which runs via Darmstadt.

### Findings of a trial

A simplified simulation with the data of 2026-12-30: only hops and line sections within Germany, not week by week, without
manual decisions, and with the shortest candidate that fits instead of the best match.

- 18 abstract line sections are long-distance-only, and 310 are mapped to a regional path.
- The long-distance view derived from these has 359 view sections and 42 promoted stations. 102 abstract line sections are
  divided, 36 of them at stations where long-distance trips stop, among them Würzburg – Treuchtlingen.
- Most promoted stations look right, such as Frankfurt Stadion, Bebra, Wunstorf, Elmshorn and Plochingen. Some may only be
  there because S-Bahn trains have tracks of their own, such as Nürnberg-Steinbühl.
- Trains from Frankfurt Flughafen towards Mannheim join at Frankfurt Stadion instead of Zeppelinheim, because the
  regional network has no direct line section from the airport to Zeppelinheim.

The paths of the hops that have no abstract line section, in trip days. A detour is more than 1.5 times as long as the
distance between the two ends, both as the crow flies:

| Hops are pathed in | Detours | Second path about as good |
|---|---|---|
| the abstract network, as now | 5.4 % | 7.6 % |
| the long-distance view | 5.4 % | 9.9 % |
| the view, then the full network with the limits above | 3.9 % | 11.5 % |
| the view, then the full network without limits | 8.2 % | 15.2 % |
| only the full network | 6.9 % | 42.5 % |

So the long-distance view alone removes no detours: that takes the search in the full network, and only with limits. The
many promoted stations it adds (75 instead of 42) still need a look.

## Examples to fix

Trips between Würzburg and Treuchtlichen should go via Ansbach. Currently, they can't be pathed so, because the line
section Ansbach to Treuchtlingen is missing. Instead, there is a section Würzburg to Treuchtlingen, which should be
mapped to the path via Ansbach.
