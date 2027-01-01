# Domain Model

## Infrastructure

Our infrastructure data is from RINF, the register of the European Union Agency for Railways (ERA). Its terms and how
they relate are in the [RINF visual glossary](rinf-glossary.html); open it in a browser. What else
we know about the data is in [rinf.md](rinf.md).

Where a line crosses the German border, the data has a border point at which the line section of each country ends.
Nearly all border points are in the data of both countries, with the same ID. For now, we only use what is marked as
German in the input data, so our network ends at the border points.

German railway lines have one or two tracks; several lines can run in parallel for a total of more than two tracks. In 
that case each track on such a section belongs to exactly one of the lines. Each line also has its own 
longitudinal reckoning.

## GTFS Timetable

In an ideal world, all trips on a route would have the same stopping pattern and the same travel time, but in really 
there's an abundance of differences. Since the route by itself does not have a path or stopping pattern or even its end 
points associated with it, all of this has to be inferred from the trips. It's also an interesting challenge to 
visualize the route variation. The current frontend does this by grouping trips according to which end points they 
have. More important would be to group by the path take, but this comparison is not transitive when the end points can 
vary. (A short trip can be on the path of two longer trips who themselves diverge in their prolongations.)

The most variable part of a route is a stopping pattern 

Maybe we'll keep the "route span" concept for now. Let's focus on the new infrastructure data first.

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
