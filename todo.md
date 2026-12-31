# Todo

Increments to implement, test and review one at a time.

Each increment lives in exactly one todo file: one that concerns only the frontend goes to [web/Todo.md](web/Todo.md).
Everything else is here. One that touches both the pipeline and the frontend stays here as a whole and is not cut into
two parts.

# WARNING: project transition from GTFS second guessing to using actual infrastructure data

A lot of the old code still needs to be deleted and associated concepts removed from documentation and memory.
We need to have a clear domain model and not leak any old stuff into it.


# Next steps

 - remove old code for network derivation and merging.
 - fix links
 - move the json files loaded by the frontend into web/, so that we can still use the old frontend while building the 
   new backend. 
 - convert the 
