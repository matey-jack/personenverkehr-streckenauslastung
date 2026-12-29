# Findings about the GTFS data

What the Delfi data set of 2026-11-09 turned out to contain, where that differs from what one would expect. Numbers refer to the filtered rail data in `data/rail`.

## A GTFS route is not a "Linie" (the line as communicated to passengers)

- The same Linie is often split over several routes: 197 combinations of route_short_name and route_type occur on more than one route_id. Berlin's S1 has four route_ids, one per variant of the Linie.
- One route can bundle unrelated sections. RS3 contains trips Achern–Ottenhöfen as well as trips around Ulm; RB45 contains Limburg–Gießen and Gießen–Fulda.
- A short branch section can be the most frequent trip of a route whose other trips run elsewhere: Seebrugg–Titisee on Freiburg's S1, probably the portion of trains that split at Titisee, published as trips of its own.

## A station can have several station IDs

- Large stations have a separate ID for their underground platforms, where other lines call than above ground: "Hauptbahnhof (tief)" in Stuttgart, "Hauptbahnhof (U, Tram)" in München, "Frankfurt (Main) Hauptbahnhof tief". Other stations simply appear under two IDs, with the same name (Leipzig Hbf, Rostock Hbf) or a different one ("Altona" and "Hamburg-Altona"). `stationParts` in `Preprocessing.kt` joins these.
- Tram-train stops in front of a main station are stations of their own: "KA Hauptbahnhof (Vorplatz)", "Heilbronn Hbf/Willy-Brandt-Pl.", "Chemnitz, Hbf Bahnhofstr". So are "Frankfurt (Main) Flughafen Fernbahnhof" and "Regionalbahnhof". These stay separate.
- About 55 Czech stations appear once with a numeric ID and once with a `cz:` ID, for example "Decin hl.n." and "Liberec". These stay separate as well.
- Some trips stop twice in a row at the same station, for example at two platforms of Stolberg Hbf (RB20), or at the two IDs of a joined station. This counts as one stop.

## Long-distance stations

What `./gradlew longDistanceStations` shows:

- Long-distance and regional trips often stop at different stop IDs of a station, but these share the station part of the ID. So once stops are mapped to stations, regional routes stop at each of the 50 stations with the most long-distance trip days.
- Among the top 150, the stations without regional routes are foreign ones, Limburg (Lahn) Süd, which only long-distance trains serve, and "Flensburg [Grenze]".
- Border points are stations in the data: "Flensburg [Grenze]", "Schöna(Gr)", "Emmerich(Gr)", "Frankfurt(Oder), Grenze".

## Station names

- A few stations are named without their town: Stuttgart's main station is just "Hauptbahnhof", its underground part "Hauptbahnhof (tief)", München's "Hauptbahnhof (U, Tram)", "Ostbahnhof" and "Pasing", and the station of Brunnen (Oberbayern) just "Bahnhof".
- Names start with "S " or "S+U " where S-Bahn or U-Bahn trains call, mostly in Berlin: "S+U Berlin Hauptbahnhof".
- Main stations are spelled in four ways: "Kassel Hauptbahnhof", "Cottbus, Hauptbahnhof", "Hamburg Hbf", "Eschweiler, Hbf".

## Route Types

see [route_types_stats.txt](route_types_stats.txt)

Regional routes usually carry a prefix like RE, RB, RS, or S (106, 109). 
But the long-distance routes mostly don't. Only some have ICE, IC, or EN or a diverse set of other prefixes. 

## Trains with a regional route type that are not regional

- European Sleeper and WESTbahn have route type 106 and the short name DRF. Their non-stop hops, such as Köln – Aarau, would become line sections of the regional network. The same goes for a steam special Schorndorf – Erfurt of "Nebenbahn Gaildorf-Untergröningen", except that it runs on too few dates.
- The short name does not tell them apart: DRF is also the car shuttle to Sylt.
- IC17, IC35, IC56 and IC87 of "DB Fernverkehr (Codesharing)" have type 106 too, but many of their trips stop like regional trains. They stay in: without IC87, a false line section Bondorf – Horb appears.
- The longest trips of the other regional routes are those of RE8 (356 km) and RE3 (349 km).
- `./gradlew specialRoutes` lists the regional routes with unusual names. Beyond the agencies above, it shows no long-distance trains, but regional trains of neighbouring countries, tram-trains and museum railways. The longest is the Harz-Berlin-Express (HBX, 252 km).

## Route names

- Between Erfurt and Gera two routes are called RB21: one of Erfurter Bahn that stops everywhere, and one of Erfurter Bahn Express that stops like a regional express. `routeNameFixes` in `Preprocessing.kt` names the express one RE21.

## Long-distance routes barely have a typical trip

Routes of type 101 and 102 have up to about 200 trip groups each, and the most frequent one often covers only 5 to 15%
of the trip days. A primary route span says much less about such a route than about a regional one.

## Route type 100 contains bus-like routes

Some routes of type 100 are served at street stops, for example line 20 in Regensburg and line 430 in Ludwigsburg.

## Irregular day patterns

GTFS gives the days a trip runs through its service: a weekly pattern between a start and an end date (`calendar`),
plus single dates that are added or removed (`calendar_dates`).

In the Delfi data set of 2026-11-09 every service covers the same seven weeks, 2026-10-24 to 2026-12-12. Of its 9,422
rail services, 3,505 have no weekly pattern at all and run only on the dates added for them. Such services are
one-offs and construction timetables, but also regular trips that Delfi publishes as a list of dates.

So the number of trips says little about how typical a kind of trip is; the number of days they run does (see
"trip day" under "Timetable terms" in [../Domain.md](../Domain.md)).

## Diversions that became line sections

These line sections come only from trips without a weekly pattern, on 10 to 13 scattered dates. They are trains diverted
because of construction, over tracks that exist, so they stay in the network:

- Dormagen – Köln Süd: RE5, RE6 and RE7 passing Köln Hbf by.
- Langhagen – Plaaz: RE5 and RE50 between Waren (Müritz) and Rostock without Güstrow.
- Hanau-Wolfgang – Großkrotzenburg: RB58, RE54 and RE55 running via Hanau-Wolfgang instead of Hanau-Großauheim.
- Frankfurt (Main) Flughafen Fernbahnhof – Stadion: S8 and S9 using the long-distance station of the airport. Trains that
  pass Stadion without stopping use this line regularly.

## Trips along a line

- Trips that take another path between two stations of a line are common around junctions: between Pirschheide and
  Charlottenhof on the RB33 line, some trips run via Werder (Havel) and Potsdam Golm.
- Trains stand before their last station: RB33 takes much longer over its last hop into Potsdam Hbf than the trains
  passing through.
- The S-Bahn of Berlin has 18 more stations between Königs Wusterhausen and Jungfernheide than the RE2 line, among them those of the Ringbahn.
- A station where no main route span stops is often served only at the edge of the day: the only train stopping at every station of the RE2 line leaves Cottbus at 03:42.
