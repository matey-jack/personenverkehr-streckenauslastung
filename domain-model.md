# Domain Model

The application and documentation aims to use a unified model where all relevant terms from ERA's RINF data set as well 
as the standardized GTFS terminology are part of our domain vocabulary. If there are conflicting uses of the term, we 
will decide how to deal with them. This document won't repeat all existing RINF and GTFS definitions; the most 
important ones are already in the README.md and the rest is defined in the documents linked from there or below.

In addition to the pre-existing terminology, we will add our own, notably "trip groups" and "trip paths" (or just 
"paths") which we'll define here. 

## Infrastructure

Our infrastructure data is from RINF, the register of the European Union Agency for Railways (ERA). Its terms and how
they relate are in the [RINF visual glossary](rinf-glossary.html); it's an interative document: open it in a browser. 
What else we know about the data is in [rinf.md](rinf.md).

RINF has these types of operational points:

| Type             | German             | Meaning                                                                                  |
| ---------------- | ------------------ | ---------------------------------------------------------------------------------------- |
| station          | Bahnhof            | Has switches, so that trains can start, end, turn, or pass each other there.             |
| passenger stop   | Haltepunkt         | Trains stop there for passengers, but can't change tracks.                               |
| junction         | Abzweigstelle      | Trains can change from one line to another, outside of a station.                        |
| switch           | (not known yet)    | Provisional: we keep RINF's term until we know what these points are.                    |
| border point     | Grenze             | Where a line crosses the border of Germany. (Nothing actually happens here, the point is only there, because the data model needs one.) | 
| technical change | Streckenwechsel    | Where one line ends and the track continues as another line. (Nothing physical here, as above.)                             |

"Switch" is probably misleading, because it sounds like nothing more than a set of points (Weiche). What we know about
these places is in [rinf.md](rinf.md), "Operational points of the type switch".

Where a line crosses the German border, the data has a border point at which the line section of each country ends.
Nearly all border points are in the data of both countries, with the same ID. For now, we only use what is marked as
German in the input data, so our network ends at the border points.

German railway lines have one or two tracks; several lines can run in parallel for a total of more than two tracks. In 
that case each track on such a section belongs to exactly one of the lines. Each line also has its own longitudinal 
reckoning. 

## GTFS Timetable

TODO: make or find a better data model explanation than ![GtfsClassDiagram.svg](GtfsClassDiagram.svg); something in the 
Visual Glossary style (with strong verbs or phrases linking the entities) would be nice.

### Grouping the trips within a route 

Purpose of the grouping: 
1. previous experience has shown that some routes are better visualized as separate sub-routes (each corresponding to a 
   set of trips); this should be kept and improved where possible. 
2. it might be helpful to run the full pathing algorithm only for some representative trips and then path other trips 
   on the same paths. Depending on the algorithms use, this can change the resulting path for some odd trips, for 
   example to be more aligned with the more regular trips of their group.  

In an ideal world, all trips on a route would at least share the same path and only differ in travel time and omitting 
some stops, including stops at the end which make the trip shorter. But in reality, trips vary in all those aspects. 
Trip grouping should help us focus on the important variations for display and for pathing, while removing clutter that 
comes from small variations.

Here are the kinds of variations that trips within a route have:

- The most variable part of a route is the travel times, which should probably not go into the grouping unless it 
  affects the pathing of a trip. (Although we might decide that slower trips within a group will follow the same path 
  as faster trips within that group. But then again, slower travel time could also mean that different trips are 
  corresponding to different traction models, that is, different rolling stock.)   

- The next most variable is the stopping pattern within trips of the same path. Probably those should go into the same 
  group, unless omitting a stop combines with faster travel time and thus hints at a different path taken.

- Then there's the "route span" concept, depending on the endpoints of the trip. This was used for display in the 
  previous frontend (see Git tag `before-infrastructure-viewer`) and worked quite well!

- The biggest difference between trips is when they take different paths, even when belonging to the same route. This 
  should be the most important aspect for grouping trips, but the existence of a shorter trips makes this an ambiguous 
  problem: the shorter trips might not even include the subsequence of stop that differs in two other trips, so they 
  could belong to both groups. This means that comparing trips by path is not transitive, it doesn't lead to 
  well-defined groups unless we add some more rules on handling this. 


## Pathing

For local trains, I expect pathing ambiguities only near big railway hubs, where there might be lots of connecting 
tracks in some places. But getting that wrong won't be visible on the map unless we zoom in. And I am not yet making 
timetables for the hub stations, only for longer lines.

For long-distance trains, we can still have ambiguities, but the line lengths, line speeds, and train speed and 
acceleration model lets us find which path is fastest and that one is almost always taken. A notable exception is the 
Stuttgart to Ulm line via Göppingen which is used temporarily while Stuttgart 21 is being built.

As an additional pathing hint on mixed lines, we can see that slower trains have some waiting time in their trips when 
a faster train is overtaking them.


## Train motion model

It'd be great fun to have a full model of longitudinal train dynamics, but probably our infrastructure data isn't
precise enough to use that. To get the actual hard limits on buffer time between trains we'd need the positions of
signals, switches, and axle counters... so we leave that for another time. (Also, it wouldn't really work to discuss
this in English, since many rules and regulations vary by country, and we'd need to use German to create an actual model
of the German railways.)

To judge how much precision we need, let's consider how the data will be used:
 - for long-distance trains, calculated travel times for several train models are a valuable input into which path a 
   trip could actually be taking. (Never a path that would take more time than the trip has between stops!)
 - equally for long-distance trains, estimating when the train passes at nodes and at stations where it may overtake a 
   slower train. Seeing a slower train's trip actually waiting at such a station is valuable evidence that the 
   long-distance trip is actually pathed there.
 - generally to make the train graphs (graphical timetables) look better and see possible conflicts better. Here is 
   where the infrastructure precision limits apply. 

### Simplest possible model: max-speed per train; constant acceleration for all trains.

This would actually not be too bad for long-distance trains, because they stop so rarely! Acceleration matters more for 
changing line speeds (including passing through stations), so it's the power-dependent part of acceleration, not the 
constant tractive effort region.

Local and regional trains stop more often, but with modern electric locomotives there is only a 10-second difference 
between a high-adhesion S-Bahn train and a loco-hauled double-decker to reach 140 km/h.

So, as much as I would like to have a model of train power and initial (maximal) acceleration, we probably wouldn't 
notice the difference in our results.

The only thing I insist on doing is having at least two different acceleration values for trains:
 - local electrical multiple unit (EMU) trains: 1.0 m/s² up to 50 km/h, then decreasing to 0.3 at 140 km/h (and 
   decreasing more if they go faster).
 - other local trains and medium-speed InterCitys: 0.5 m/s² up to 50 km/h, then decreasing to 0.1 at 160 km/h.
 - high-speed trains: 0.5 m/s² up to 90 km/h, then decreasing to 0.1 at their max speed; thus the curve is flatter for 
   trains with higher max speed. (We could vary the transition speed to be around 1/3 of the max speed, but again, I 
   think we wouldn't see a difference in our graphs.)

From those four constants per train, we can derive the acceleration `a` given the current velocity `v` as:

    a(v) = a₀ · v_t / max(v, v_t) − D · (v / v_max)²

    with D = a₀ · v_t / v_max − a_res

The upside of being so imprecise is that we can apply this with almost no knowledge about the train types. We'll assume 
that: 
 - everything called "S-Bahn", except around Dresden, is an EMU.
 - all ICEs have a similar profile, despite different max speeds. (ICE-L might be different, we'll see if that shows up 
   in our results. Always good to check the initial results, before over-engineering something.)
    * There are currently up to five speed classes of ICEs currently: ICE-T, ICE-4 with 7 carriages, and ICE-L have 
      230 km/h, the 
      refurbed ICE 1 has ?? km/h, ICE 4 long and XL have 265 km/h, ICE 3 has 300 km/h, and ICE 3neo has 320 km/h. 
 - all other trains fall in the middle.

While we don't know which speed-class of ICE runs on a trip, we can calculate the minimal max speed needed to do that 
trip on the infrastructure. That is a very helpful information! We can then assign the trip to this train type for the 
graphical timetables. And we can allow the user to upgrade the train to a higher speed, so that more buffers appear in 
the timetable. (Although only near line sections which allow those higher speeds.)
