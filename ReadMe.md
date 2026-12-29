# Personenverkehr Streckenauslastung

The aim of this project is to show graphical timetables of German railway lines with all passenger trains that run
there. For this, we estimate the operational timetables from the published one. Later, they also allow to estimate the
capacity usage of the lines. Caveat: most lines also carry freight trains which cannot be estimated from the published
timetables. But the operational timetables might show gaps that hint at scheduled paths for freight trains.

## The two parts

- [pipeline/](pipeline/ReadMe.md): Kotlin programs that read the published timetable (GTFS), derive the network and
  timetables from it and write them as data files, plus HTML reports to check them.
- [web/](web/ReadMe.md): the frontend that shows the data written by the pipeline: the network viewer and later the
  timetable pages. So far, it has a [spec](web/Spec.md) and a first version of the viewer.

## Documents

| Document | Content |
|---|---|
| [Domain.md](Domain.md) | all terms and the process: start here |
| [GtfsData.md](GtfsData.md) | the published timetable: filtering, pre-processing, and what is odd about the data |
| [RoutesAndHubs.md](RoutesAndHubs.md) | rules for route spans, variants, directions and hub stations |
| [NetworkDerivation.md](NetworkDerivation.md) | deriving line sections, trip pathing, manual decisions and warnings |
| [LongDistanceNetwork.md](LongDistanceNetwork.md) | the plan for the long-distance trains |
| [Timetable.md](Timetable.md) | the plan for the graphical timetables: content, passing times, train physics |
| [web/Spec.md](web/Spec.md) | the pages of the frontend |
| [Todo.md](Todo.md), [web/Todo.md](web/Todo.md) | open work |
| [ReadMeDevelopment.md](ReadMeDevelopment.md) | rules for working on the project |

## Inputs

The basic input data is a GTFS data set for all of Germany. We discard all transit modes that are not heavy rail.

Other inputs can be given optionally:

- hints for the path of trains that are not obvious from the timetable
- max speeds and acceleration/deceleration for specific trains (by type and line)
- exact distance and max speed information between stations of specific lines

All of those are given in text files whose format we need to define.

## Program architecture

We follow an incremental approach using a lot of separately running programs (all accessing the same data model).

The first set of programs visualizes the input data in different ways, so we can verify small cleanups, like
station-groupings or name fixes.

The second set derives the infrastructure data and again visualizes it for verification. Later this will also allow us
to incorporate and edit any manual additions to infrastructure and train pathing. Network diagrams are already a nice
intermediate result to explore and enjoy.

And the final set creates the actual timetables that we are after.

These programs are the steps of the pipeline (`pipeline/`). Their visualizations for verification are HTML reports; the
visualizations for exploring the results are the pages of the frontend (`web/`), which reads the data files the pipeline
writes.

## Way of working

I am always writing the spec and docs first, often using present tense even for things that are not implemented yet.
There's [Todo.md](Todo.md) which breaks the things to implement into increments that I'll test and review individually.

The rules for working on the code (for example: no merges) are described in
[ReadMeDevelopment.md](ReadMeDevelopment.md).
