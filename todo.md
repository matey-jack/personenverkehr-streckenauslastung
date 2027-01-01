# Todo

Increments to implement, test and review one at a time.

Each increment lives in exactly one todo file: one that concerns only the frontend goes to [web/Todo.md](web/Todo.md).
Everything else is here. One that touches both the pipeline and the frontend stays here as a whole and is not cut into
two parts.

# WARNING: project transition from GTFS second guessing to using actual infrastructure data

A lot of the old code still needs to be deleted and associated concepts removed from documentation and memory.
We need to have a clear domain model and not leak any old stuff into it.


# Next steps

 - build the infrastructure viewer, see [web/Spec.md](web/Spec.md), "Infrastructure viewer".
   * First test whether SVG stays smooth with all line sections (almost 12,000) or whether we need a canvas.
   * Upper limits of the speed classes: 60, 100, 120, 160, 200, 250 and 300 km/h.
   * It replaces the network viewer. Remove that one's code, data files and documentation.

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

