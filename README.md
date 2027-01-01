# Personenverkehr Streckenauslastung

The idea behind this project is to answer questions like "How crowded is the German rail network from passenger trains 
alone?" or "How much buffer is there on a given line between trains before a delay of one spreads to others?" from 
public data alone.

Most lines also carry freight trains, which are not in the published timetables. But gaps between the passenger trains 
might hint at scheduled paths for freight trains.

We are doing the development using Domain-Driven Design, which means that we keep all terminology between code, 
documentation, and external documents and industry-specific vocabulary in close sync. We also describe all inputs, 
outputs, and algorithms in domain-terms first. Developers, including AI agents, are expected to understand the concepts 
and point out discrepancies between what the code does and what railway terms usually mean. 

The input data:
 - Railway infrastructure (RINF) descriptions from ERA.
 - GTFS timetables from Delfi.

There's a glossary in the domain-model.md, but four terms you should know before reading on:

|English   |German   |source   |meaning   |
|---|---|---|---|
|trip   |Zugfahrt   |GTFS   |A train run with times, once per day on a specified number of days. (In an ideal world, many trips would run every day, but in practice, there are gaps, often filled by similar trips.)   |
|route   |Linie   |GTFS   |A collection of related trips, ideally all taking the same path and stopping at mostly the same stations.   |
|line   |Strecke   |RINF   |Sequence of line sections that share a line number. (Line numbers are officially assigned by the railway authority and well known in the industry.)   |
|operational point   |Betriebsstelle   |RINF   |A named place on the network: a station, a stop, a junction, a switch or a border point.   |
|line section  |Streckenabschnitt   |RINF ("section of line")   |The stretch of one line between two neighbouring operational points. Every trip has to run accross a connected path of lines between the stations where it stops.   |

"Station", "Junction", "Path" and many other terms are in the Domain Model glossary.

The program's output:
 - railway network graphs on which the routes can be seen. We show several projections of the full graph of German 
   railways, because the full graph is too much to look at. Since different German regions reuse the same route names 
   (like RE1, S5, RB22, ..) our regional projections also avoid having several routes of the same name in one picture.
 - approximate operational timetables for a line (or sequence of lines). Those contain on the trips on that line, 
   whether they stop there or just pass through. This is our main tool to check how often we can expect our train 
   conductor to say "sorry for the delay; we are waiting for another train".

The code is in these folders:
 - [pipeline/](pipeline/README.md): TypeScript programs that turn the input data into the files the frontend shows.
 - [web/](web/README.md): the frontend.
 - `domain/`: the TypeScript code that both of them share.
 - [pipeline-old/](pipeline-old/README.md): Kotlin programs that read the GTFS timetable. Parts of them will be ported
   to `pipeline/`, then the folder will be deleted.

The main challenge in getting from the input to the output is the "pathing of trains". This is trivial for local trains
that stop at all stations; it requires simple searches for regional trains that stop at least at one station for every 
line they use. But the same task is more tricky for long-distance trains which can go more than 100 km without 
stopping. The GTFS timetables have only stops for most of those trains, whereas the network has many different paths 
between those stops. Sometimes there is a note on pass-through stations, but even those still leave several possible 
paths.

A smaller challenge is to estimate the times at which trains pass at stations or junctions where they don't stop. To 
help with this and the pathing problem, we use a simplified physical model of train speeds and accelerations. (And we 
avoid saying "acceleration or braking" by seeing the latter as negative acceleration.)

## Documents

| Document                                                     | Content                                                                            |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| [domain-model.md](domain-model.md)                           | our terms and the models of routes, paths and train motion: start here             |
| [rinf-glossary.html](rinf-glossary.html)                     | the terms of the infrastructure data and how they relate (open it in a browser)    |
| [rinf.md](rinf.md)                                           | what else we know about the infrastructure data                                    |
| [gtfs-data.md](gtfs-data.md)                                 | the published timetable: filtering, pre-processing, and what is odd about the data |
| [extended-gtfs-route-types.md](extended-gtfs-route-types.md) | the list of the GTFS route types, including the extended ones                      |
| [timetable-output.md](timetable-output.md)                   | the plan for the content of the graphical timetables                               |
| [web/spec.md](web/spec.md)                                   | the pages of the frontend                                                          |
| [good-examples.md](good-examples.md)                         | designs that Robert likes, as a model for new ones                                 |
| [todo.md](todo.md), [web/todo.md](web/todo.md)               | open work                                                                          |
| [future-ideas.md](future-ideas.md)                           | ideas that are not planned yet                                                     |
| [readme-development.md](readme-development.md)               | rules for working on the project; `pipeline-old/` and `web/` have their own, too   |
