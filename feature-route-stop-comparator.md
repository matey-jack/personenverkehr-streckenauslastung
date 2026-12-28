# Route stop comparator

Feature for some later date, not yet prioritized.

This is to compare stopping patterns along a span of a route.

It should list all the stops that the route span passes through on the vertical axis (or left column if we see this as 
a table).

Then it should group all the trips of the route span by stopping pattern, and sort the trip group by trip days.

For each trip group make a column and show on which station it stops.

In the header show the trip days for the group and also the min, median, and max travel time.

Above the table, list the spans of the route as clickable items, so that one can be selected and its trips shown below.

Assume that the route itself will be selected on another screen (hub stations view or regional network graph).
 - ideally, we could pass a list of same-named routes of the same region, because they usually have related spans. And 
   comparing the spans could also let as rename the routes as we've done with the RB21/RE21 in the Erfurt region.


TODO: integrate the hub stations report into the dynamic app; at a minimum, simply by copying the static HTML file into 
the public dir of the frontend, so that the same dev server can serve it. 
