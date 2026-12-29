
TODO: this file overlaps with the "regional route grouping" from pipeline/spec.md. Both should be merged.

We made this part to validate that we can correctly group all the stop IDs that belong to a single station, at least 
for the stations that are hubs in our network. As a side benefit, it also allows us to see the route names in a 
regional context. Names like RE1 apply by regional transport authority (sometimes the Bundesland, ) and we don't have 
those authorities in the given data, so the hub stations serve as a replacement.

The first step needs to be a filtering of all long-distance stations to be in scope and a grouping of stations from the
GTFS data into logical stations, manually giving priority to several stations in the same city. From that we'll cap all
the trips to just those stations and only signal further intermediate stops symbolically and further stops past the
last in-scope station with a labeled arrow. This should reduce the manual work and also make the diagrams more legible.
And the number of different trips by route should be reduced.
