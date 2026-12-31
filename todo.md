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
     - entities and data fields that we need are line sections, junctions, stations; their positions, lengths, max 
       speed, and track count.
     - TODO: there might be more, I need to learn about the data model
