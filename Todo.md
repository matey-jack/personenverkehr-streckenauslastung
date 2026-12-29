# Todo

Increments to implement, test and review one at a time.

Each increment lives in exactly one todo file: one that concerns only the frontend goes to [web/Todo.md](web/Todo.md).
Everything else is here. One that touches both the pipeline and the frontend stays here as a whole and is not cut into
two parts.

# Next steps

- Validate the regional network graph by looking at many examples. Fine-tune it, and decide the doubtful hops in the
  manual input files, see [NetworkDerivation.md](NetworkDerivation.md), "How to decide". So far, only Frankfurt Süd –
  Frankfurt Hbf is decided.
- Bring the long-distance trains into the network, see "Long-distance network" below.

# Long-distance network

The spec is [LongDistanceNetwork.md](LongDistanceNetwork.md). This plan covers the abstract network, and at the end the
junctions. Mapping it to the full network is planned after the abstract network has been validated. The numbers here
were measured on 2026-12-29 with a throwaway copy of the code, so they have no step in the pipeline that repeats them.

## Open questions

The spec has the decisions already taken. Each question has a proposal, which the increments below assume.

To be decided before increment 1:

1. **Bielefeld – Hamm:** comparing week by week makes this a line section, probably a wrong one (see
   [LongDistanceNetwork.md](LongDistanceNetwork.md), "Closures"). Proposal: decide `no-section`. The alternative is a
   stricter rule: a hop is only a line section if it is too fast for the hop chains both in the same week and over all
   weeks. This would probably avoid such cases, but is not tried out.

To be decided before increment 3:

2. **What does the filter count?** Proposal: "at least N trips on at least D dates", counting both directions together.
   It starts without a restriction. For comparison: of the 138 routes, 125 have at least 1 trip on 35 dates, 91 at least
   4, and 71 at least 6. The duplicate trips (about 5 %) are counted twice for now.

To be decided before increment 4:

3. **Which country is a station in?** The station ID tells it: `de:`, `ch:` and so on, or a numeric ID with the UIC code
   of the country. Border points like "Kehl(Gr)" and "Emmerich(Gr)" do have the German code 80.
   Proposal: use the ID, and count only Basel Bad as German by a list of exceptions. Basel SBB and Salzburg are the
   other ends of line sections with an end in Germany, so they are shown anyway.

To be decided before increment 5:

4. **Travel times over a junction:** the input file only has lengths. Proposal: divide the median of each replaced hop
   by length, and take the median over all hops with the section.
5. **Junctions in the saving:** nobody stops at a junction, so passing it saves no time. Decision: it doesn't count as a
   station passed.
6. **Stations that only regional trains serve:** the example Karlsruhe – Mannheim needs one as a junction. Decision: a
   subnetwork file can declare any station of the GTFS data, also if no long-distance train stops there.
7. **Term:** in [Domain.md](Domain.md), a junction is a station. It has to be extended to junctions without a station,
   and "subnetwork" needs a definition.

To be decided before merging long-distance and regional networks: 
 - should the regional network be compared week by week as well?

## Increments

### 1. The pipeline writes the abstract network

- A new step `longDistanceNetwork`, which shares its code with the `network` step: split `network()` in `Network.kt`
  into loading with the checks that only concern the regional network (`MAX_REGIONAL_TRIP_KM`, unknown agencies), and
  the rest, which is the same for both.
- `RegionalInput` is used for both by now: rename it to `NetworkInput`, and `RegionalTrips.kt` to match.
- The same file names in folders of their own: `data/network/long-distance/`, `data/reports/long-distance/` and
  `data/manual/long-distance/`. The formats don't change; `source` names the route types and agencies used.
- The input files start with the decisions of the spec, "Manual decisions".
- The trips are compared week by week (`weeklyTripGroups`), unlike those of the regional network.
- The trial step `longDistanceSections` stays, because it compares with the regional network.
- Add the step to `pages.yml`, its data files to `web-check.sh`, and a row to the table in
  [pipeline/ReadMe.md](pipeline/ReadMe.md). Run the checks of `committedFiles.test.ts` on both networks.
- Tests: `mini_gtfs` with R1 as a long-distance route, as in the test of the trial step; a decision for one network
  doesn't affect the other.

Done when: the files of the regional network are unchanged byte for byte, the non-stop trips Stuttgart – Mannheim run
via Vaihingen (E), and no decision is reported as `manual-unused` or `manual-impossible`. Expect about 130 hops with
doubts about line sections, and 140 with doubts about pathing. (Measured before the comparison week by week.)

After this, go through the doubts and fill in more manual decisions, only for Germany.

### 2. The frontend shows it

- The burger menu at the top left switches between the two networks. Each is loaded when it is first shown, and keeps
  its own selection, highlighted route and zoom.
- `selectNetwork` gets the shown routes and an optional limit of the distance, instead of always deriving both from the
  hub stations. For the long-distance network, all routes are shown, and nothing is cut.
- The names of the routes as in the spec, "Showing it".
- No hub search, no pills, and stations can't be clicked. Heading and labels name the network shown.
- Rename `RegionalNetwork` in `web/src` to `Network`, also in [Domain.md](Domain.md), and describe the page in
  [web/Spec.md](web/Spec.md).
- Tests: selection without hub stations; the regional viewer behaves as before.

Done when: the whole network can be zoomed and panned smoothly, clicking a route highlights it, and switching back
shows the regional network as it was left.

### 3. Filter by the number of trips

- `routes.json` gets a column with the number of trips of each route per date, sorted in descending order and without
  the dates. The number at position D tells whether a route passes the filter. This raises `ROUTES_VERSION` for both
  networks.
- Two inputs above the route list, for the trips and the dates, with the number of routes shown. The graph shows only
  what these routes use. If the highlighted route is filtered out, it is no longer highlighted. Changing the filter
  keeps the zoom.

Done when: 6 trips on 35 dates shows 71 routes without a restriction by country, and going down to 1 trip on 1 date
shows all.

### 4. Filter by country

- `network.json` gets a column with the country of each node, found in the pipeline (question 3). This raises
  `NETWORK_VERSION`.
- The sidebar gets a list of the countries to select from, with the rule of the spec, "Detail decisions". It applies together with the
  filter by trips.

Done when: at the start, only Germany is shown, with the first stations beyond the border, and selecting Austria adds
its lines.

### 5. Manually added junctions

- Read the json5 files as in the spec, "Manually added junctions", and report all mistakes together, as for the other
  input files.
- Replace the hops listed there by the new line sections, before the lines are joined. The trip pathing takes the
  declared subnetwork for them.
- Write the junctions as nodes with `isStation` false; the frontend shows them differently from stations.
- Start with Planena (Halle, Leipzig, Erfurt), as it needs only one junction. Then the lines around Mannheim, which
  replace the makeshift pathing decision for Stuttgart – Mannheim.

Done when: the three lines meet at Planena, and the trips Halle – Erfurt and Leipzig – Erfurt share the line from there.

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
