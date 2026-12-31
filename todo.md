# Todo

Increments to implement, test and review one at a time.

Each increment lives in exactly one todo file: one that concerns only the frontend goes to [web/Todo.md](web/Todo.md).
Everything else is here. One that touches both the pipeline and the frontend stays here as a whole and is not cut into
two parts.

# WARNING: project transition from GTFS second guessing to using actual infrastructure data

A lot of the old code still needs to be deleted and associated concepts removed from documentation and memory.
We need to have a clear domain model and not leak any old stuff into it.


# Next steps

 - convert the .nq files to something more efficient and also filter all data to keep only Germany and the current 
   version (2027).
     - "only Germany" means every element that is in Germany plus every border line up and including to the first 
       foreign station. 
     - entities and data fields that we need include line sections, individual tracks, junctions, stations; their 
       positions, lengths, max, speed, track direction, and gradientProfiles. ==> when in doubt about a data field, 
       bring it. 
     - TODO: there might be more, I need to learn about the data model

 - build a small infrastructure viewer: UX like the old regional network graph, but no routes, only infrastructure 
   data. Hovering a line section should show all the attributes. Lines should have different styles according to 
   number of tracks (single/double or parallel lines), electrification, max speed.
   * I will keep running the old frontend in an old copy of this project, so that the code can be completely refactored 
     to the new data model.

 - this is the point where we decide if we keep NodeJs and remove Kotlin. We should use it to also clean up the docs:
   * do the remaining kebab-case renames
   * remove README-old.md, salvaging anything good it still has
   * recreate an index of documents in the main README.md
   * create or update the glossary of infrastructure and timetable terms; especially the intersection between the ERA 
     and Delfi data sets.

 - first draft of the pathing algorithm; and add the regional routes back to the frontend by extending the new 
   infrastructure data format.

 - a long-distance filter: create a copy of the network with only stations where long-distance trips stop or where 
   there paths diverge. All intermediate stations removed and virtual lines drawn wherever a long-distance trip has its 
   path. Also add this to the frontend. 

At that point, the old app's functionality will be restored, and we can proceed to actually add the timetables.

