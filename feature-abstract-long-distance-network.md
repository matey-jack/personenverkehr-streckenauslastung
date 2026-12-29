# abstract long-distance network

TODO: this spec overlaps with some sections of spec/pipeline.md. What follows here is newer and might supersede the 
other. 

The purpose of this feature is two-fold:
 - in the immediate term it allows to see the long-distance network without doing the work of pathing it down to the 
   smallest line sections.
 - later it will be a first step in integrating long-distance routes and lines into the full network of all routes and 
   lines. I hypothesize that doing this integration as a two step-process makes it easier to debug, because the result 
   of the first step is very easy to audit. 

What it does: basically build a network graph very similar to the regional one, using the same algorithms and 
visualization rules. Only the meaning of the data is different. A line section in the long-distance graph can 
correspond to an actual direct line section in the full network graph, but it could also correspond to (part of) a line 
of the full graph, because it maps to a line with regional stops that all long-distance trains skip. This is why we 
call the lines and line sections of the long-distance graph **abstract lines** and **abstract line sections.**

decisions already taken:
 - Input are all long-distance lines as determined by the RouteType class.
 - The output should be separate files (from the regional network job) both for the warning CSVs and the json output. 
   Probably same filenames in a different folder.
 - Manual decisions come from the same input files as the regional network. The reason for this is that some routes can 
   change from regional to InterCity between timetable years, and we want to keep the pathing decisions for both. 
    * TODO: check if this can lead to ambiguities.
 - We can already integrate the data input for junctions and use it for line sections that have no intermediate 
   regional stops. (Maybe we can also extend it to "import" or map some selected regional-only stations into the 
   long-distance network when those stations are junctions for long-distance trains. That would be great!) 
 - The frontend should be able to use almost the same implementation as for the regional network graph. 

Frontend spec:
 - The long-distance graph has no selection of included hubs or routes; it always shows the entire network. Stations 
   have no on-click action.
 - A new top-left burger menu switches between the regional and long-distance networks. (A future version could also 
   offer jumping from any station in the long-distance graph to a regional graph with all the lines stopping at that 
   station.)

decisions to take:
 - Define the algorithm to map abstract line sections onto the full network. Can the same pathing-decisions file format 
   be used?


