# Network Merging

It's practical to derive long-distance and regional networks separately, because almost all of the network's line 
segments correspond to actual hops of regional train trips, whereas hops of long-distance trains often use via stations 
that are not revealed directly by a filling hop chain.

The application is going to have one full network for both regional and long-distance trains, but we keep two separate
views of it. Each shows only its own routes. The terms are defined in [Domain.md](Domain.md), "Merging the networks".

## Why we still derive two networks

Deriving two networks and then merging them has a disadvantage: some hops get absurd paths in the abstract network, and
these could cause errors later. The frontend doesn't need two networks, as both views come from the full network. So could
we path the long-distance hops directly in the full network?

We tried that, see "Findings of a trial", and it is clearly worse: the regional network has so many lines that several
paths fit the travel time of a long hop. The abstract network knows which stations long-distance trains really connect,
and that is the best hint we have. So we keep it, but as an intermediate result:

- Its line sections are mapped one by one. The absurd paths don't matter for this, because whether a hop becomes a line
  section doesn't depend on the paths of the trips.
- Its paths are only a first suggestion. Each one is checked, and replaced if it isn't convincing.

What remains is the risk of a wrong path that passes the check. Not tried yet: starting with the regional network and
adding the long-distance hops from the shortest to the longest, without an abstract network.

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
that network.) They are found in two ways, by dividing and by searching, see [Domain.md](Domain.md), "Merging the
networks".

## Data model

Everything is stored in terms of the full network, and the long-distance view is computed from that:

| Data | Content |
|---|---|
| **abstract network** | As derived now. The merging only reads it, in the same run of the pipeline, so it needs no file once the frontend shows the long-distance view instead. To check it, there are the reports. |
| **full network** | Everything from the regional network, the long-distance-only line sections with their stations, and later the manually defined subnetworks. Each node and line section has its origin. |
| **mappings** | For each abstract line section, a path in the full network and a status: clear, doubtful or manual. For a long-distance-only line section, the path is just this one. |
| **paths of the hops** | For each hop of a trip group, a path in the full network, and where it comes from: a mapping, the abstract network, a search in the full network, or a manual decision. The timetables use these paths. |
| **long-distance view** | Its nodes and view sections, each with its path in the full network. It has no information of its own. |

All of them use the same station IDs.

### Travel times in the full network

To compare long-distance hops with paths in the full network, its line sections need travel times of long-distance trains.
They come from the mappings, starting with the abstract line sections that have the shortest paths:

- The line sections of the path that already have a time keep it. The others share the remaining time, in proportion to
  their regional travel times.
- If the remaining time is implausible, for example negative, the others get an estimate instead, and the mapping is
  reported. This can be a sign of a wrong mapping, such as Dortmund – Gelsenkirchen via Bochum.
- Line sections that no mapping uses get an estimate, too: the regional time, shortened because long-distance trains don't
  stop there.

### Promoted stations and pure junctions

In both, no long-distance trip stops, so neither counts as a station in between when a hop is compared with a path. They
differ in how we know in which directions trains can run, for example that none can run from one branch to the other:

- **Regional station,** promoted or not: a path can go from one line section to another if the path of a regional trip or a
  mapping does. The mappings alone aren't enough: none goes from Frankfurt Hbf via Frankfurt Stadion towards Mannheim, but
  regional trains do.
- **Pure junction:** the manual input tells the directions, see [LongDistanceNetwork.md](LongDistanceNetwork.md),
  "Manually added junctions".

## The algorithm

The steps are those in [Domain.md](Domain.md), "Merging the networks". They run once, in this order, and no step uses the
result of a later one. In particular, the long-distance view is only the last step, and nothing is pathed in it.

**Starting the full network (step 1).** It starts as a copy of the regional network. Then the manually defined subnetworks
are put in, with their pure junctions and line sections, see [LongDistanceNetwork.md](LongDistanceNetwork.md), "Manually
added junctions". This comes before the mapping, so that abstract line sections can be mapped to paths over the junctions.
Until there are such subnetworks, the full network simply starts as the regional one.

**Mapping (step 2).** The candidates are paths in the full network as it is after step 1, compared by travel time.

- For a new parallel section, candidates that pass all stations of its hop chain are left out first. The section only exists
  because its trips are too fast for this way. It can still be mapped to another candidate: Stuttgart – Ulm isn't
  mapped to the line via Göppingen, but to the one via Merklingen. München Pasing – München Ostbahnhof has no other one:
  the trips take 11 minutes, and all candidates that avoid München Hbf take at least 30. So it becomes long-distance-only.
- If no candidate is left, because the fast trips are too fast for all of them or a station is missing there,
  a long-distance-only line section is added to the full network. The median isn't enough for this: because of a
  closure, that of Ingolstadt – Nürnberg fits the path via Treuchtlingen. (The right path via Allersberg and Kinding is
  missing in the regional network, also because of the closure.)
- In all other cases, the best path is taken, and reported if it is doubtful.

**Pathing the other hops (step 3).** A hop with an abstract line section takes its mapping. Every other hop already has a
path in the abstract network. In this path, each abstract line section is replaced by its mapping, which gives a path in the
full network. It is kept if it is convincing: it fits the travel time, is no detour, and passes no station twice.

Otherwise, the full network is searched. There are two reasons why the abstract network may have no convincing path:

- The line is known, but the abstract network lacks a node where the hop would have to join or leave an abstract line
  section. For example, a hop Ansbach – Treuchtlingen can't use the section Würzburg – Treuchtlingen there. In the full
  network it can use the same line, because the mapping passes Ansbach. The search prefers such lines.
- No abstract line section is mapped to the line. Then only the search can find it.

Without limits, the search does more harm than good, so:

- Line sections that no mapping uses count as longer, so that a path leaves the known lines only where it has to.
- The path found is only taken if there was none before, or if it is clearly shorter and fits the travel time at least as
  well.
- All hops are searched in the same state of the network. So the result doesn't depend on their order, and a line found for
  one hop doesn't attract the trips of others. The report lists the hops for which a line was added.

**Deriving the long-distance view (step 4).** This is described in the next section.

Manual decisions override the mappings and the paths. If possible, those about mappings have the same format as those about
pathing.

Not solved: a wrong path that fits the travel time and is no detour isn't noticed. In the trial, this happens to some of the
trips Frankfurt Hbf – Mannheim, which run via Darmstadt.

### Deriving the long-distance view

The input is a set of paths in the full network, and nothing else:

1. Take all nodes and line sections that these paths use.
2. The nodes of the view are the stations where long-distance trips stop, and all others where at least three of these
   line sections meet. The latter are promoted stations, or pure junctions.
3. Everything between two neighbouring nodes becomes one view section.

The travel time of a view section is the sum over its line sections in the full network. The view has no travel times of
its own. TODO: there is actually no such thing as "travel time of a line section or line or path", since this depends on
the performance and max speed of the train as well as the stopping pattern. At the minimum, we need to distinguish 
regional and long-distance travel times. At the maximum, every trip group of every route should have it's travel time 
recorded. An intermediate granularity would be to store min/med/max time per route or route span.

### Findings of a trial

A simplified simulation with the data of 2026-12-30: only hops and line sections within Germany, not week by week, without
manual decisions, and with the shortest candidate that fits instead of the best match.

- 18 abstract line sections are long-distance-only, and 310 are mapped to a regional path.
- The long-distance view derived from these mappings alone has 359 view sections and 42 promoted stations. 102 abstract line
  sections are divided, 36 of them at stations where long-distance trips stop, among them Würzburg – Treuchtlingen.
- For 12 mappings, the remaining travel time is implausible.
- Most promoted stations look right, such as Frankfurt Stadion, Bebra, Wunstorf, Elmshorn and Plochingen. Some may only be
  there because S-Bahn trains have tracks of their own, such as Nürnberg-Steinbühl.
- Trains from Frankfurt Flughafen towards Mannheim join at Frankfurt Stadion instead of Zeppelinheim, because the
  regional network has no direct line section from the airport to Zeppelinheim.

The paths of the hops that have no abstract line section, in trip days. A detour is more than 1.5 times as long as the
distance between the two ends, both as the crow flies:

| Paths of the hops | Detours | Second path about as good |
|---|---|---|
| in the abstract network, as now | 5.4 % | 7.6 % |
| **from the abstract network, then a search with limits** | 3.9 % | 15.1 % |
| in a preliminary long-distance view, then a search with limits | 3.2 % | 11.8 % |
| in a preliminary long-distance view, then a search without limits | 6.3 % | 13.1 % |
| only a search in the full network, preferring line sections of the mappings | 8.2 % | 31.4 % |
| only a search in the full network | 5.6 % | 37.0 % |

- We chose the second row. The third one has slightly fewer detours, but needs the view before it is complete, and sends
  Fulda – Eisenach via Kassel. The second one finds the right path via Bebra for nearly all of these trips. If the median of
  the mappings is taken for the travel times instead, both have about the same number of detours (3.7 % and 3.9 %).
- About 11 % of the trip days get another path than the one from the abstract network.
- The final view has 77 promoted stations. The additional ones still need a look.

## Examples to fix

Trips between Würzburg and Treuchtlingen should go via Ansbach. The abstract network has a section Würzburg – Treuchtlingen
that bypasses Ansbach. The mapping (step 2) puts it on the line via Ansbach, and with it all trips with this hop. No search
is needed. In the long-distance view, Ansbach then divides it into two view sections, so Ansbach – Treuchtlingen appears.
