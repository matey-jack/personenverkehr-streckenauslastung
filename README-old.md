# Personenverkehr Streckenauslastung

The aim of this project is to show graphical timetables of German railway lines with all passenger trains that run
there. For this, we estimate the operational timetables from the published one. Later, they also allow to estimate the
capacity usage of the lines. Caveat: most lines also carry freight trains which cannot be estimated from the published
timetables. But the operational timetables might show gaps that hint at scheduled paths for freight trains.

## The two parts

- [pipeline-old/](pipeline-old/README.md): Kotlin programs that read the published timetable (GTFS), derive the network and
  timetables from it and write them as data files, plus HTML reports to check them.
- [web/](web/README.md): the frontend that shows the data written by the pipeline: the network viewer and later the
  timetable pages. So far, it has a [spec](web/spec.md) and a first version of the viewer.

## Documents

## Way of working

I am always writing the spec and docs first, often using present tense even for things that are not implemented yet.
There's [todo.md](todo.md) which breaks the things to implement into increments that I'll test and review individually.

The rules for working on the code (for example: no merges) are described in
[readme-development.md](readme-development.md).
