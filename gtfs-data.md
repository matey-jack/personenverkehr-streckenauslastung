# GTFS data

What we do with the published timetable before deriving anything from it, and what we found out about it on the way.

## The GTFS files

A GTFS data set is a set of tables, each in a text file. This diagram shows them and the IDs that connect them:

![GTFS tables and the IDs that connect them](GtfsClassDiagram.svg)

We use the column on the left, from `agency` to `stops`, plus `calendar` and `calendar_dates`.

## Filtering

We filter all routes by the route_type, keeping only types 100 to 199, see
[ExtendedGtfsRouteTypes.md](ExtendedGtfsRouteTypes.md). We then filter all trips, keeping only ones relating to the
retained route_ids. And then similarly filter stop_times, stops, and so on.

Fun fact: I really had to run this only one time. Thereafter, I worked from the filtered data only.

## Pre-processing

The filtered data in `data/rail` is still the raw GTFS data, plus the columns described in
[pipeline/ReadMe.md](pipeline/README.md), "Running". Every step of the pipeline applies the following rules when loading
it, so everything written for users (the HTML reports and the data files of the frontend) agrees on stations, names and
days. The rules are implemented once, in `Preprocessing.kt`, which also has the lists of fixes. For the reasons for the
fixes, see "Findings". (Exception: `routeCounts` shows the route names as they are in the data.)

- **Stations:** each stop is mapped to its station. That is its parent station or, if it has none, the stop itself,
  reduced to the station part of the ID: the first three components of IDs like `de:13076:4782:1:1`. Then the duplicate
  IDs of a station are joined (`stationParts`).
- **Station names:** the name of a station is that of its own stop or, if the data has none, the alphabetically first
  name of its parts. An "S " or "S+U " in front is removed, and "Hauptbahnhof" is shortened to "Hbf". A few names are
  replaced entirely (`stationNameFixes`).
- **Station coordinates:** those of the station's own stop or, if the data has none, the mean of its parts.
- **Stops:** several stops of a trip in a row at the same station are one stop, from the first arrival to the last
  departure.
- **Route names:** a few short names are replaced (`routeNameFixes`). Then the variants of a route get their suffixes
  (see [RoutesAndHubs.md](RoutesAndHubs.md), "Variants"). These are computed from all rail routes in every step, so that
  a regional route has the same suffix whether or not the step loads the other routes. The reports of `tripGroups`,
  `specialRoutes` and `longDistanceStations` show the short names without suffixes.
- **Days:** the days of a trip are those of its weekly pattern (`calendar`), without the removed and with the added
  dates (`calendar_dates`). Trips that run on no day are ignored, except in the reports of `tripGroups`.
- **Route types:** the long-distance routes known only by their agency (see [RoutesAndHubs.md](RoutesAndHubs.md),
  "Regional and long-distance routes") get a type of their own, "Other Long Distance", but keep their `route_type` code.
  The same goes for the regional routes of the type "Railway" and "Other Regional".
  This and the types and agencies of the regional network are defined in `RouteTypes.kt`.

The regional network leaves out some more trips, see [NetworkDerivation.md](NetworkDerivation.md), "The regional
network".

## Findings

What the Delfi data set of 2026-11-09 turned out to contain, where that differs from what one would expect. Numbers
refer to the filtered rail data in `data/rail`.

### A GTFS route is not a "Linie" (the line as communicated to passengers)

- The same Linie is often split over several routes: 197 combinations of route_short_name and route_type occur on more
  than one route_id. Berlin's S1 has four route_ids, one per variant of the Linie.
- One route can bundle unrelated sections. RS3 contains trips Achern–Ottenhöfen as well as trips around Ulm; RB45
  contains Limburg–Gießen and Gießen–Fulda.
- A short branch section can be the most frequent trip of a route whose other trips run elsewhere: Seebrugg–Titisee on
  Freiburg's S1, probably the portion of trains that split at Titisee, published as trips of its own.

### A station can have several station IDs

- Large stations have a separate ID for their underground platforms, where other lines call than above ground:
  "Hauptbahnhof (tief)" in Stuttgart, "Hauptbahnhof (U, Tram)" in München, "Frankfurt (Main) Hauptbahnhof tief". Other
  stations simply appear under two IDs, with the same name (Leipzig Hbf, Rostock Hbf) or a different one ("Altona" and
  "Hamburg-Altona"). `stationParts` in `Preprocessing.kt` joins these.
- Tram-train stops in front of a main station are stations of their own: "KA Hauptbahnhof (Vorplatz)", "Heilbronn
  Hbf/Willy-Brandt-Pl.", "Chemnitz, Hbf Bahnhofstr". So are "Frankfurt (Main) Flughafen Fernbahnhof" and
  "Regionalbahnhof". These stay separate.
- About 55 Czech stations appear once with a numeric ID and once with a `cz:` ID, for example "Decin hl.n." and
  "Liberec". These stay separate as well.
- Some trips stop twice in a row at the same station, for example at two platforms of Stolberg Hbf (RB20), or at the two
  IDs of a joined station. This counts as one stop.

### Long-distance stations

What `./gradlew longDistanceStations` shows:

- Long-distance and regional trips often stop at different stop IDs of a station, but these share the station part of
  the ID. So once stops are mapped to stations, regional routes stop at each of the 50 stations with the most
  long-distance trip days.
- Among the top 150, the stations without regional routes are foreign ones, Limburg (Lahn) Süd, which only long-distance
  trains serve, and "Flensburg [Grenze]".
- Border points are stations in the data: "Flensburg [Grenze]", "Schöna(Gr)", "Emmerich(Gr)", "Frankfurt(Oder), Grenze".

### Station names

- A few stations are named without their town: Stuttgart's main station is just "Hauptbahnhof", its underground part
  "Hauptbahnhof (tief)", München's "Hauptbahnhof (U, Tram)", "Ostbahnhof" and "Pasing", and the station of Brunnen
  (Oberbayern) just "Bahnhof".
- Names start with "S " or "S+U " where S-Bahn or U-Bahn trains call, mostly in Berlin: "S+U Berlin Hauptbahnhof".
- Main stations are spelled in four ways: "Kassel Hauptbahnhof", "Cottbus, Hauptbahnhof", "Hamburg Hbf", "Eschweiler,
  Hbf".

### Route types

`./gradlew routeCounts` prints how many routes there are by short-name prefix and route type.

Regional routes usually carry a prefix like RE, RB, RS, or S (106, 109). But the long-distance routes mostly don't. Only
some have ICE, IC, or EN or a diverse set of other prefixes.

### Trains with a regional route type that are not regional

- European Sleeper and WESTbahn have route type 106 and the short name DRF. Their non-stop hops, such as Köln – Aarau,
  would become line sections of the regional network. The same goes for a steam special Schorndorf – Erfurt of
  "Nebenbahn Gaildorf-Untergröningen", except that it runs on too few dates.
- The short name does not tell them apart: DRF is also the car shuttle to Sylt.
- IC17, IC35, IC56 and IC87 of "DB Fernverkehr (Codesharing)" have type 106 too, but many of their trips stop like
  regional trains. They stay in: without IC87, a false line section Bondorf – Horb appears.
- The longest trips of the other regional routes are those of RE8 (356 km) and RE3 (349 km).
- `./gradlew specialRoutes` lists the regional routes with unusual names. Beyond the agencies above, it shows no
  long-distance trains, but regional trains of neighbouring countries, tram-trains and museum railways. The longest is
  the Harz-Berlin-Express (HBX, 252 km).

### Route names

- Between Erfurt and Gera two routes are called RB21: one of Erfurter Bahn that stops everywhere, and one of Erfurter
  Bahn Express that stops like a regional express. `routeNameFixes` in `Preprocessing.kt` names the express one RE21.

### Long-distance routes barely have a typical trip

Routes of type 101 and 102 have up to about 200 trip groups each, and the most frequent one often covers only 5 to 15%
of the trip days. A primary route span says much less about such a route than about a regional one.

### Route type 100 is a mixed bag

The 42 routes of the general type "Railway" (100) belong to 14 agencies that have no routes of another type. None of the
routes is a long-distance one, and all routes of an agency are of the same kind:

- **Regional trains** (11 routes, `regionalRailwayAgencies`): RB46, RB47, RB61, RB64 and RB65 around Stuttgart, the
  tram-trains C11, C13, C14 and C15 of Chemnitz, RB54 Aulendorf – Pfullendorf, and the Wendelsteinbahn. RB54 runs on only
  3 dates, so the 10-date rule leaves its line out of the network.
- **Czech trains** (23): 22 routes of "CD", which is Ceske Drahy under another name, and L24 of "Trilex", which runs
  entirely in Czechia. Only CD 083 comes to Germany, mostly with the same trains as U28 of DB Regio.
- **Duplicates** (2): Lößnitzgrundbahn and Weißeritztalbahn of "DB-Nahverkehr". The same trips are there with type 106,
  by "SDG Sächsische Dampfeisenbahngesellschaft mbH".
- **Museum railways** (2): SWB Schorndorf – Welzheim and 527 Markersdorf-Taura – Schweizerthal-Diethensdorf, which run on
  two days and one day.
- **Buses** (4): 20 in Regensburg, 430 in Ludwigsburg, 841 Schweinberg – Walldürn, and RB63E in Tübingen, a rail
  replacement.

The short name does not tell them apart: RB63E is a bus, and the tram-trains have no usual prefix.

### Irregular day patterns

GTFS gives the days a trip runs through its service: a weekly pattern between a start and an end date (`calendar`), plus
single dates that are added or removed (`calendar_dates`).

In the Delfi data set of 2026-11-09 every service covers the same seven weeks, 2026-10-24 to 2026-12-12. Of its 9,422
rail services, 3,505 have no weekly pattern at all and run only on the dates added for them. Such services are one-offs
and construction timetables, but also regular trips that Delfi publishes as a list of dates.

So the number of trips says little about how typical a kind of trip is; the number of days they run does (see
[domain-model.md](domain-model.md), "Timetable terms").

### Diversions that became line sections

These line sections come only from trips without a weekly pattern, on 10 to 13 scattered dates. They are trains diverted
because of construction, over tracks that exist, so they stay in the network:

- Dormagen – Köln Süd: RE5, RE6 and RE7 passing Köln Hbf by.
- Langhagen – Plaaz: RE5 and RE50 between Waren (Müritz) and Rostock without Güstrow.
- Hanau-Wolfgang – Großkrotzenburg: RB58, RE54 and RE55 running via Hanau-Wolfgang instead of Hanau-Großauheim.
- Frankfurt (Main) Flughafen Fernbahnhof – Stadion: S8 and S9 using the long-distance station of the airport. Trains
  that pass Stadion without stopping use this line regularly.

### Trips along a line

- Trips that take another path between two stations of a line are common around junctions: between Pirschheide and
  Charlottenhof on the RB33 line, some trips run via Werder (Havel) and Potsdam Golm.
- Trains stand before their last station: RB33 takes much longer over its last hop into Potsdam Hbf than the trains
  passing through.
- The S-Bahn of Berlin has 18 more stations between Königs Wusterhausen and Jungfernheide than the RE2 line, among them
  those of the Ringbahn.
- A station where no main route span stops is often served only at the edge of the day: the only train stopping at every
  station of the RE2 line leaves Cottbus at 03:42.

### Measurements behind the network derivation

These numbers led to some of the rules in [NetworkDerivation.md](NetworkDerivation.md). They were measured on 2026-12-29
with the rules and manual decisions of that day, so they change with those.

- **10-date rule:** requiring `REGULAR_WEEKS` instead would remove about 180 line sections, most of them real.
- **Trips take the line section of their hop:** of all trip days on hops with a line section, 1.1 % also fit another
  path (108 of 6,848 hops). Only 0.02 % are also more than 3 minutes slower than the trips that clearly take the line
  section (19 hops). Some hops have no such trips to compare with. So about 20 hops are reported instead of 108.
- **Hops without a line section of their own:** about 1,700, for which the travel time decides.
- **Via stations:** one station was enough for 635 of the 667 paths in question that are no line section, and two for 29
  more.
- **`detour`:** a path more than twice as long as the crow flies, for hops of at least 3 km, finds 48 hops. 18 of them
  have no other warning about the hop, although several look wrong, for example Dortmund-Mengede – Dortmund Hbf and
  Flughafen München – Freising.
- **`mixed-paths`:** 160 pairs of hop and route, 51 of them without another doubt about pathing.
- **`unproven-section`:** 55 line sections, many of them one-minute hops of the trams in Karlsruhe and Heilbronn. If only
  trips that are too fast counted as evidence, it would be 81.
- **Warnings left out:** no line section is faster than 140 km/h. More than 100 pairs of station IDs are close together.

## Regional transport authorities

This is the body that owns the regional line numbers like RB10, and RE1, which are only unique in a specific region.

That region sometimes is
 - a Bundesland (maybe in Bayern?),
 - sometimes a part of a Bundesland (at least Niedersachsen, Sachsen, and NRW have different authorities, but maybe they
   keep their number sets separate anyway).
 - and in case of VBB it's two Bundesländer together; also Hamburg and Bremen don't have their own number-set, but share
   with their neighboring Länder.

Anyway, we are lucky enough that even though planning is very regionalized, the trains usually go across regional
borders. Only some kinds of tickets are a bit difficult, because you need several for the same trip. This can be
especially weird when riding first class on regional trains while using a Deutschlandticket.

Note that S-Bahn numbers are given by metropolitan network which is smaller than the regional transport authority; For
some regional S-Bahn networks like Rhein-Neckar and Karlsruhe, those two even overlap physically. Only the Rhein-Rhur
S-Bahn and Rhein-Sieg S-Bahn have so much regional overlap that they keep their numbers segregated.
