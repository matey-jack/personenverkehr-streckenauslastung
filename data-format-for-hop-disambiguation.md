# data format for hop disambiguation

## Rationale

We want to regenerate the network graph from new GTFS data when that comes out.
We also want to regenerate when changing the derivation algorithms or one of its parameters.

In all those cases, we want to reuse any manual decisions that have been made in previous run, while also surfacing any new ambiguities. Therefore we separate:
 - files written by the network derivation run, listing found ambiguities (and their current resolution either by heuristic or from the manual input files).
 - files written by the user ("manual input files") which state how specific hops should be resolved.

An ambiguous hop contains data on the hop itself and the subsuming hop chain from another trip. 

The resolution is either to derive a seperate line section for the hop or to consider its trip to pass through the stated hop chain. It should be enough to state only one of the intermediate stops to identify the hop chain to use. If the hop chain passes through a hub station or junction, we name that.

## Behavior notes

When a trip includes a hop that has both a direct line section (maybe added because of another trip which does that 
same hop faster) and another path passing several stops, it might still pass via the indirect route.
This needs to be recorded on the trip somehow, so it can be shown correctly in the network graph now and timetables 
later.


## Output Files

Filename: found-ambiguities.csv
to decide: should we include the date of the run and a counter in the filename, so we can keep old versions and better compare them? probably yes!

A route in this file will always be added with four columns:
 - ID
 - shortName
 - both ends of its primary span

A stop in this file always has its ID, GTFS name, and the user-facing names as resolved by TODO{name of the component that does that resolving}.

Columns in the file for the hop itself:
 - number of routes which have this hop; route which has the most trips with this hop.
 - number of trips of the named route with this hop; number of all trips with this hop.
 - the two stops of the hop.
 - the min, median, and max travel time of trips for that hop, separately for the named route and over all routes
 
A "subsuming hop chain" can be found in trips that have different, but travel-time-consistent, stopping patterns between the hop ends. If an ambiguous hop between A and Z has a possibly subsuming trip with stops A ... B ... Z where one of the hops is itself ambiguous, the output file should not list any candidate for the A to Z hop until a resolution for the possibly subsuming hop chain has been defined.

If all the possible subsuming hop chains are consistent with each other, then aggregated all trips containing any of them in the following columns

TODO: is there actually a better word than "subsuming" for this? 

Columns in the file for the candidate subsuming hop chain:
 - number of routes which have trips with an intermediate stop on the hop
 - route with the most such trips
 - number of such trips within the named route; total number of such trips
 - min, median, and max travel time of such trips, both for trips on the named route and all trips
 - min, median, and max intermediate stops on such trips, both for trips on the named route and all trips
 - full list of all the intermediate stops aggregated from all such trips (even if none of the trips stops at all of them).
 
TODO: how should we call a trip that fills in stops on the ambiguous hop? "filling trip"?

## Input files

Filename: resolved-hops.csv

Fields:
 - ends of the ambiguous hops with ID and user-facing name
 - optionally, name of an intermediate hop
 
If no intermediate hop is given, then the ambiguous hop defines its own line segment, otherwise it doesn't.
The user-facing name of the stops should be validated (but leniently) when reading the file.
This is to avoid errors, because users might have copy-pasted a wrong stop-id and then completely misread the entry in the file.

Is that enough information? Is it practical to use?

