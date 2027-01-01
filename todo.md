# Todo

Increments to implement, test and review one at a time.

Each increment lives in exactly one todo file: one that concerns only the frontend goes to [web/todo.md](web/todo.md).
Everything else is here. One that touches both the pipeline and the frontend stays here as a whole and is not cut into
two parts.

# WARNING: project transition from GTFS second-guessing to using actual infrastructure data

A lot of the old code still needs to be deleted and associated concepts removed from documentation and memory.
We need to have a clear domain model and not leak any old stuff into it.

## Open questions for our work mode

 - how to track open analysis tasks vs open coding tasks? for big coding tasks, we will have a separate feature spec 
   (own section or own doc), which can have a readiness level on top. But small coding tasks can just appear anywhere 
   in a todo-list. Or started spontaneously with just a prompt to the coding agent.


# Ready items

Our current working mode is still in the Whirlpool Process of Model Exploration, which means that the model 
documentation is a work in progress and different docs can still contradict each other. We'll not do the big work items 
in order, but pick from each area what is ready to do and has the highest value. There should be a working end-to-end 
prototype implementation before we do a huge cleanup round of the code and documentation. But any terms that we can 
already settle, we do so as soon as that's clear.

Ready items:
 - port the parquet trip loading from Kotlin

Before porting anything from Kotlin, write a spec for that, based on the existing documentation and code. Then let the 
user approve this spec.

Items to do in parallel:
 - analyze how the station names or IDs from RINF and GTFS can be matched. This should include station grouping and the 
   station naming fixes we already have in pipeline-old/ in Kotlin. 

 - analyze options for trip grouping within a route, with a focus of using this for pathing, because we can't get 
   feedback from the visualization side before the first implementation of pathing is done. 

## List of Work areas

 - this is the point where we decide if we keep NodeJs and remove Kotlin. We should use it to also clean up the docs:
   * create or update the glossary of infrastructure and timetable terms; especially the intersection between the ERA 
     and Delfi data sets.

 - areas of Kotlin code to be ported:
     - GTFS to parquet conversion
     - parquet trip loading, including the station name fixes
     - partitioning the routes into long-distance and regional – this is proven good and to be ported as is.
     - no trip grouping – we follow our own, new design.
     - no pathing – also completely new design.
     - ANALYZE what else is there 

 - first draft of the pathing algorithm
  
 - bring routes back to the frontend; start with long-distance routes, because that doesn't depend on the regional 
   filter yet to be designed. 
   * The Git tag `before-infrastructure-viewer` has the code of the network viewer, for example
     `git show before-infrastructure-viewer:web/src/network/highlight.ts`. Worth a look in `web/src/network/`:
     `names.ts` and `routeList.ts` (names and order of the routes), `highlight.ts` and `layout.ts` (route spans side by
     side), `hops.ts` and `routesOn.ts` (tooltips); and in `web/src/view/`: `RouteList.tsx`, `NetworkGraph.tsx` and
     `Tooltip.tsx`, with what they need of `tooltipState.ts` and `web/src/geo/place.ts` (tooltips beside a path and with
     clickable names).

 - once we have the long-distance routes, we can add a long-distance filter to the frontend (see 
   [web/spec.md](web/spec.md), "Abstracted long-distance mode")

 - analyze what the operational points of the type "switch" are, and find a better term for them, or several. The 
   hypothesis and what we know so far are in [rinf.md](rinf.md), "Operational points of the type switch". Worth checking:
   the names that end in a switch number, the third number in the "StrUeb" names, and a sample on a track map.
   Done when: the types in [domain-model.md](domain-model.md), "Infrastructure", have their final terms, and the code 
   uses them.

## Work areas where Robert wants to think and write more before starting them

 - decide on how regional lines should be shown: starting from a hub station as in the old app? (This start should then 
   probably be selected on the long distance map, not via a separate view.)

At that point, the old app's functionality will be restored, and we can proceed to actually add the timetables.

