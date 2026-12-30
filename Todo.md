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


## Increments

### 1. basic network merging

See [NetworkMerging.md](NetworkMerging.md)

Task: adding some line segments to the long-distance network whose existence is derived from a path in the regional 
network that connects two stations that are also in the long-distance network.

Goal of this adding: make the paths of long-distance trips more realistic, since many of them use line sections that 
don't exist as hops in the trip data. (They might not even be hop chains in the regional trip data; some might be 
regional network paths consisting of line sections that have been derived from different trips.)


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
- At a junction without a station, the path finder only allows the directions that the listed hops use.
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
