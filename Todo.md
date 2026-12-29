# Todo

Increments to implement, test and review one at a time.

Each increment lives in exactly one todo file: one that concerns only the frontend goes to [web/Todo.md](web/Todo.md).
Everything else is here. One that touches both the pipeline and the frontend stays here as a whole and is not cut into
two parts.

# Next steps

- Validate the regional network graph by looking at many examples. Fine-tune it, and decide the doubtful hops in the
  manual input files, see [NetworkDerivation.md](NetworkDerivation.md), "The three files". So far, only Frankfurt Süd –
  Frankfurt Hbf is decided.
- Maybe after that, bring the long-distance trains into the game of network derivation, see
  [LongDistanceNetwork.md](LongDistanceNetwork.md).

# Documentation

- [ ] Condense [NetworkDerivation.md](NetworkDerivation.md), which was put together from four documents. Move the tables
  of columns to the KDoc of the parsers and report writers, and keep the meaning of each decision, one example row and
  the order of work. Parameter values are only in the code, so remove them here. Drop dated measurements, or move them
  to the findings in [GtfsData.md](GtfsData.md).
- [ ] Merge the overlapping sections of [LongDistanceNetwork.md](LongDistanceNetwork.md), and those of
  [Timetable.md](Timetable.md) with [web/Spec.md](web/Spec.md), "Graphical timetable".
- Maybe create a visual glossary of all the terms in [Domain.md](Domain.md), maybe as a simple Mermaid flowchart.

# Later iterations

- [ ] Decide what to do about trains on separate tracks other than the S-Bahn of Berlin and Hamburg: the other S-Bahn
  networks still fill lines.
- Path finding for long-distance trains (which stations are passed without stopping). The format of the manual decisions
  about pathing (see [NetworkDerivation.md](NetworkDerivation.md)) is meant to work for them, too.
- Graphical timetable visualization and critical-point (Zugfolgezeit) summary. At first, the passing times are estimated
  in proportion to the median travel times of the line sections. The pipeline has to write the times of the trips for
  this.
- Train-physics model and fitting of acceleration, braking, maximum speed and buffer times, step by step as needed.
- Input file formats for train parameters and exact line data.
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
