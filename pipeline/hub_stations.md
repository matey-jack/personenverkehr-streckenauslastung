
We made this part to validate that we can correctly group all the stop IDs that belong to a single station, at least 
for the stations that are hubs in our network. As a side benefit, it also allows us to see the route names in a 
regional context. Names like RE1 apply by regional transport authority (sometimes the Bundesland, ) and we don't have 
those authorities in the given data, so the hub stations serve as a replacement.

The first step needs to be a filtering of all long-distance stations to be in scope and a grouping of stations from the
GTFS data into logical stations, manually giving priority to several stations in the same city. From that we'll cap all
the trips to just those stations and only signal further intermediate stops symbolically and further stops past the
last in-scope station with a labeled arrow. This should reduce the manual work and also make the diagrams more legible.
And the number of different trips by route should be reduced.

We can build a test page from this which shows the list of all long-distance routes in a sidebar and an SVG of the
network on the main page. Use the station coordinates to place stations in the SVG. Show only one station by city and
label it with only the name of the city. When a route is selected and shown on the map, show the actual names of the
stations in each city, but only one per city, preferring Hbf if there are more than one. When that doesn't break all
ties, I'll give override rules later.
Lines of the map can be visually differentiated between mixed line (with regional traffic, this actually includes
some high-speed lines, so we don't need to manually add those), pure high-speed line (no regional stops), and yet
unclassified "large" hops of "Sprinter" type trains.

On the sidebar, include a filter asking for a minimal number of trips on a minimal number of days. This way we can start
from the major routes and dial it up over time.
