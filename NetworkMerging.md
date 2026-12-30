# Network Merging

It's practical to derive long-distance and regional networks separately, because almost all of the network's line 
segments correspond to actual hops of regional train trips, whereas hops of long-distance trains often use via stations 
that are not revealed directly by a filling hop chain.

While the application is going to have one unified network graph for both regional and long-distance train, we keep the 
visualizations of both separated: each one shows only its own routes and lines, plus a few relevant lines derived from 
the other data set as follows:
 - The regional network graph shows all long-distance line sections that connect two nodes already in its graph and 
   that are not mapped to an existing path in the regional graph. Basically, this will only add a few 
   long-distance-only lines like Kassel–Fulda, Stuttgart-Mannheim, Frankfurt–Köln. High-speed lines carrying regional 
   traffic such as Nürnberg–Ingolstadt, Stuttgart–Ulm, or Erfurt–Coburg–Bamberg will already be in the regional graph 
   anyway. (But a direct section Erfurt–Bamberg, bypassing Coburg, should probably be added.)
 - The long-distance graph needs some line sections from the regional one, because otherwise long-distance trips will 
   be routed along stupid, unrealistic paths, simply because the long-distance trip set has no hops for those line 
   sections. 

Line sections coming from the other data set should be visualized differently, perhaps dashed.

The long distance graph should also import some regional stations and use them as junction nodes. For example, trains 
from and of the four Frankfurt stations towards the south join at Frankfurt Stadion or Lousia (Hbf and Süd) or later at 
Zeppelinheim and Neu Isenburg (the former joining with Flughafen).


## Correspondence between the networks

Basically, almost all line sections of the long-distance network correspond to a path in the regional networks. Those 
paths need to be found and their mapping stored, so that the long-distance trips can be associated with those regional 
lines and shown in the timetables.
We can probably use a modified travel time heuristic (accounting for higher speed of long-distance trains) to decide 
whether a long-distance line section maps to a regional path or is a new section in the merged network.

Additionally and importantly, the basic long-distance network derived just from GTFS trip hops is missing some line 
sections that also correspond to paths in the regional network. (Or sometimes even just hops or hop chains or lines in 
that network.)

to be designed:
 - how do we find just those line sections that the long-distance network is missing in order to correctly path its 
   trains? Maybe specifically look for initial pathings that have a "path too slow" warning?

## Examples to fix

Trips between Würzburg and Treuchtlichen should go via Ansbach. Currently, they can't be pathed so, because the line 
section Ansbach to Treuchtlingen is missing.
