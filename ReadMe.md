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
| [NetworkMerging.md](NetworkMerging.md) | the plan for merging the regional and the long-distance network |
| [DomainRethought.md](DomainRethought.md) | a proposal to rethink network derivation, trip pathing and merging, with new terms; nothing of it is decided |
| [experiments/](experiments/ReadMe.md) | the scripts behind the numbers of that proposal |
| [Timetable.md](Timetable.md) | the plan for the graphical timetables: content, passing times, train physics |
| [web/Spec.md](web/Spec.md) | the pages of the frontend |
| [Todo.md](Todo.md), [web/Todo.md](web/Todo.md) | open work |
| [GoodExamples.md](GoodExamples.md) | designs that Robert likes, as a model for new ones |
| [ReadMeDevelopment.md](ReadMeDevelopment.md) | rules for working on the project |

## Inputs

The basic input data is a GTFS data set for all of Germany. We discard all transit modes that are not heavy rail.

Other inputs can be given optionally:

- hints for the path of trains that are not obvious from the timetable
- max speeds and acceleration/deceleration for specific trains (by type and line)
- exact distance and max speed information between stations of specific lines

All of those are given in text files whose format we need to define.

## Program architecture

There's two different ways of visualizing data, but both use the same data model:
 - for early data exploration, separate Kotlin programs write HTML or CSV outputs directly.
 - for the network graphs and final timetables Kotlin exports JSON data which is then visualized by an interactive 
   frontend application.

The Kotlin code in `pipeline/` has the more elaborate data model. The TypeScript frontend in `web/` has a simpler data 
model, but it uses the same terms and definitions; it just doesn't implement all of them.

Our main visualizations are:
 - network graphs which show the infrastructure as it was derived (read: guessed) from the GTFS trip data.
 - graphical timetables for a specific path (sequence of lines) on that derived network.

The big domain challenge is to show all trains in the graphical timetables, even those (usually long-distance trains) 
which do not stop anywhere on the selected path. The elaborate data model is needed to derive (with minimal extra 
manual input) which paths those long-distance trains are taking on the network.

## Way of working

I am always writing the spec and docs first, often using present tense even for things that are not implemented yet.
There's [Todo.md](Todo.md) which breaks the things to implement into increments that I'll test and review individually.

The rules for working on the code (for example: no merges) are described in
[ReadMeDevelopment.md](ReadMeDevelopment.md).
