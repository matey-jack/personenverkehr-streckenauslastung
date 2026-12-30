# Todo

Increments to implement, test and review one at a time.

Each increment lives in exactly one todo file: one that concerns only the frontend goes to [web/Todo.md](web/Todo.md).
Everything else is here. One that touches both the pipeline and the frontend stays here as a whole and is not cut into
two parts.

# Next steps

We are currently in a data validation phase where we have several kinds of tasks:
 - improving the visualizations to allow for better debugging, which means finding wrong pathings and guessing what 
   would fix them.
 - improving the automatic network derivation using better heuristics. In particular adding the merging of regional and 
   long-distance network.
 - starting to add manual decisions to override or confirm heuristics; up to entire subnetworks with junction nodes 
   that are impossible to derive from the GTFS data.

We are not doing this work area by area, but always pick an item from any area which seems to help most. 
In a way, it's alternating between diagnosing network bugs and fixing them.

# Long-distance network

This is currently partly implemented: the prototype works, and we're now tuning the algorithms and data to get as close 
as possible (or at least as close as needed for our purpose) to the real Germany network graph. Its spec is 
[LongDistanceNetwork.md](LongDistanceNetwork.md). 

Example routes that are taking weird paths and need fixing:
- ICE 4: too many stops in Frankfurt in weird order.


## Known cases for manual input

We don't try to solve these with heuristics. Add new cases here when we come across them.

Subnetworks with junctions, see increment 3:
- Planena: Halle, Leipzig, Erfurt.
- The lines around Mannheim: Stuttgart, Vaihingen (E), Heidelberg and Karlsruhe.
- Frankfurt Flughafen – Zeppelinheim: trains from the airport towards Mannheim join the line from Frankfurt Stadion at
  Zeppelinheim. The regional network only has a path via Frankfurt Stadion.
- Aschaffenburg – Würzburg: a station on the regional line becomes a junction, where the direct line begins.

Decisions about line sections or pathing:
- Frankfurt Flughafen – Wiesbaden: some trips are sent via Limburg Süd.
- Bamberg – Erfurt, bypassing Coburg: perhaps a `section`, see increment 1h.
- Stuttgart – Ulm: some trips of route 42 seem to take the direct line, but the decision sends all of them via Göppingen.

To be checked once the mappings exist (increment 1b), as they may be wrong:
- Frankfurt Hbf – Mannheim runs via Darmstadt for some trips in the trial (check after increment 1d).
- Dortmund – Gelsenkirchen is mapped to the path via Bochum.
- Nürnberg-Steinbühl becomes a promoted station, perhaps only because S-Bahn trains have tracks of their own.

## Increments

### 1. basic network merging

See [NetworkMerging.md](NetworkMerging.md). Goal: make the paths of long-distance trips more realistic, as far as possible
with derived data, before adding manual decisions. Other items can come in between these increments.

### 1a. Better ranking of the candidates

The trip pathing takes the candidate that matches the travel time best, so a slow train gets a detour that happens to
take as long. The more line sections the network has, the more often this happens, so this comes first.

- Try other rules for long-distance trains, for example the fastest candidate that fits, perhaps with a limit on its
  length. Compare the results in trip days.

Done when: fewer trip days are on detours, but Hanau – Würzburg still runs via Fulda after 8 November.

Increments 1b to 1d build the steps of the merging one after the other. Each one extends the same single run of the pipeline;
nothing is repeated.

### 1b. Mapping report

- Map each abstract line section to the regional network, and write a report with the path, the fit and the status.
  Nothing else changes.

Done when: Göttingen – Kassel is long-distance-only, Würzburg – Treuchtlingen has a clear mapping via Ansbach, and
Ingolstadt – Nürnberg isn't mapped to the path via Treuchtlingen.

### 1c. Long-distance view

- Build the full network with its travel times.
- Path all other hops by replacing the abstract line sections in their paths by the mappings, still without a search.
- Derive the long-distance view from the paths of all hops, with promoted stations.
- Show it in the frontend instead of the abstract network, with the origin of nodes and line sections, and with the
  abstract line sections in the tooltips. Then stop writing the files of the abstract network.

Done when: the view has the sections Würzburg – Ansbach and Ansbach – Treuchtlingen instead of Würzburg – Treuchtlingen
(this only takes the mapping from 1b), and the lines from Frankfurt Süd and Frankfurt Flughafen to Mannheim meet at
Frankfurt Stadion. Detours are only reduced in 1d.

### 1d. Searching the full network

- For hops without a convincing path after 1c, search the full network, before the view is derived. At stations where no
  long-distance trip stops, the path finder only allows the directions that regional trips or mappings use. Increment 3
  needs the same.
- Report the hops for which each line was added.

Done when: fewer trip days are on detours, Fulda – Eisenach runs via Bebra, Hamburg – Uelzen doesn't run via Büchen, and the
newly promoted stations look right.

### 1e. Manual decisions for the rest

- Go through the remaining doubts, and add manual decisions about mappings and paths, if possible in the existing formats.

### 1f. Long-distance-only lines in the regional view

- Show them there, dashed, with their stations.

Done when: Kassel – Fulda and Limburg Süd are shown there.

### 1g. Paths for the timetables

- Write the path of each long-distance trip group in the full network to a file, for the timetables.

### 1h. Lines that the travel time doesn't tell apart

- Find a way to detect lines such as Bamberg – Erfurt bypassing Coburg: the limits are so generous that its trips still
  fit the regional path via Coburg. Either stricter limits for long-distance trains, or a manual `section`.

### 1i. Gaps in the regional network

- Line closures leave gaps in the regional network, such as Berlin Hbf – Wannsee, so that mappings take a detour. Some
  will be gone once we have GTFS data of several years, because then each line is open in some of it. So wait for that.
- The line Ingolstadt – Kinding – Allersberg – Nürnberg is missing, too. Until its closure on 2 November, the RE1 stopped
  there, but our data starts on 24 October, so that is one day too few for the 10-date rule. Until we have other data,
  Ingolstadt – Nürnberg will be long-distance-only.
- Hamburg Dammtor – Altona is long-distance-only just because the regional network leaves out the S-Bahn Hamburg.


### 2. more trip and stop details in the long-distance network

Increment 2 is about seeing where the trips of a route span stop, and how the hops between these stops have been routed
through other stations. It only changes the long-distance network; the regional one keeps its behavior, see "Merging
long-distance and regional networks". The first part is done: a route span can be selected, and its stops and hops are
shown, see [web/Spec.md](web/Spec.md), "Long-distance network".

### 2b. Stop shares and all paths of a route span

- Write the different stop sequences of each main route span to `routes.json`, each with its trip days per direction and
  its path. The frontend computes the shares from them, so that thresholds can change without running the pipeline.
- The share of a station is that of the trips that stop there, among those whose path passes it, in trip days. The
  station is shown by it, instead of only as a stop or passed as now:
  - from 90 %: a filled circle
  - from 10 % to below 90 %: a pie with the share
  - above 0, but below 10 %: a hollow circle
  - no trip stops: a tick across the line. The station is on the path only because of the trip pathing.
- The tooltip of a station has the share for each direction.
- Draw all paths that the trips of the selected route span take, not only that of the typical stop sequence. The width
  shows the share of the trips.
- List the stop sequences below the graph: one row each, those with the most trip days first, and one column per station.
  Hovering over a row shows only its path. Decide how to shorten long lists: ICE 42 Hamburg-Altona – München has 47 stop
  sequences.

Done when: for ICE 10 Berlin Hbf – Köln Hbf, both the path via Wuppertal and the one via Düsseldorf are drawn, and
Dortmund is a pie.

### 2c. Show how certain the path of a hop is

- Write to `routes.json` what the trip pathing found for each hop: the travel time of the trips, how it fits the path,
  and the doubts.
- Show each hop of the selected route span by it:
  - solid: the hop has a line section of its own, or other trips of the route span stop in between
  - dashed: only the travel time supports the path
  - in a warning color: there is a doubt about its path
- The tooltip of a hop also has its travel time, that of its path, and the fit.

Done when: for ICE 10, the hop Hamm – Hagen shows the doubt, and its tooltip says that trips take 30 minutes and are routed
via Dortmund.

### 3. Manually added junctions

Open question:
1. **Travel times over a junction:** the input file only has lengths. Proposal: divide the median of each replaced hop
   by length, and take the median over all hops with the section.

Tasks:
- Read the json5 files as in the spec, "Manually added junctions", and report all mistakes together, as for the other
  input files.
- Replace the hops listed there by the new line sections, before the lines are joined. The trip pathing takes the
  declared subnetwork for them.
- At a pure junction, the path finder only allows the directions that the listed hops use.
- Write the junctions as nodes with `isStation` false; the frontend shows them differently from stations.
- Start with Planena (Halle, Leipzig, Erfurt), as it needs only one junction. Then the lines around Mannheim, which
  replace the makeshift pathing decision for Stuttgart – Mannheim.

Done when: the three lines meet at Planena, and the trips Halle – Erfurt and Leipzig – Erfurt share the line from there.

# Merging long-distance and regional networks

- TODO: define a common data model and a common behavior of the frontend for both networks. So far, only the long-distance
  network lets the user select a single route span and shows where its trips stop and how certain their paths are. To be
  decided for this:
  - how a hub station still shows that it can be clicked, if all stations look the same
  - how large the circles are: regional stations are often only about 3 km apart, so circles as large as those of the hub
    stations overlap in large graphs
- To be decided before merging: should the regional network be compared week by week as well?

# Documentation

- Maybe create a visual glossary of all the terms in [Domain.md](Domain.md), maybe as a simple Mermaid flowchart.

# Later iterations

- Decide what to do about trains on separate tracks other than the S-Bahn of Berlin and Hamburg: the other S-Bahn
  networks still fill lines.
- Path finding for long-distance trains (which stations are passed without stopping). The format of the manual decisions
  about pathing (see [NetworkDerivation.md](NetworkDerivation.md)) is meant to work for them, too.
- Graphical timetable visualization and critical-point (Zugfolgezeit) summary, see
  [Timetable.md](Timetable.md). The pipeline has to write the times of the trips for this.
- Train-physics model and fitting of acceleration, braking, maximum speed and buffer times, step by step as needed.
- Input file formats for train parameters.
- Maybe we need a general routing rule that allows only S-Bahn trains on the few lines that we know to be S-Bahn only.
  (City tunnel Leipzig notably isn't, so if there were any wrongly routed other trains there, we'd need to check them
  individually.)

# Maybe later

- **Show the rejected paths** (long-distance network viewer, follows increment 2c): clicking a hop draws the other
  candidates faintly, with their travel times. A button could copy the row for `pathing-decisions.csv`.
- **Filter by week** (long-distance network viewer, follows increment 2b): show the stops and paths of a route span only
  for the trips of a chosen week, because closures change the paths.

# Optional small features

## automatic RE/RB splitting for overlapping routes with the same shortName

If routes of such a group have their trips stopping considerably more often, use RB for those route and RE for the
others. (In most cases the group has just two members, so the split into RE/RB prefixes can replace the a/b suffix.)

Those cases should be logged to a file together with a summarized rationale (depending on how "considerably more often"
is formalized).

## route details in the network graph frontend

postponed because it needs an update of the pipeline to web data structure.

When a route span is selected, list all the route spans of that route with some details below the graph. The details
should be the same as on the hub station page's route lists: min/median/max of the number of stops, running time between
the route span's ends, agency, etc.

## Route stop comparator

This is to compare the stops of the trips along a span of a route.

It should list all the stops that the route span passes through on the vertical axis (or left column if we see this as a
table).

Then it should list the trip groups of the route span, sorted by trip days.

For each trip group make a column and show on which station it stops.

In the header show the trip days for the group and also the min, median, and max travel time.

Above the table, list the spans of the route as clickable items, so that one can be selected and its trips shown below.

Assume that the route itself will be selected on another screen (hub stations view or regional network graph).
 - ideally, we could pass a list of same-named routes of the same region, because they usually have related spans. And
   comparing the spans could also let as rename the routes as we've done with the RB21/RE21 in the Erfurt region.

TODO: integrate the hub stations report into the dynamic app; at a minimum, simply by copying the static HTML file into
the public dir of the frontend, so that the same dev server can serve it.
