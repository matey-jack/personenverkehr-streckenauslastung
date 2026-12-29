# Routes and hub stations

The exact rules for routes, route spans and hub stations, for the regional and the long-distance trains alike. The terms
are defined in [Domain.md](Domain.md), "Timetable terms".

## Regional and long-distance routes

- A **long-distance route** has one of the `longDistanceRouteTypes`, or its agency is one of `longDistanceAgencies`:
  agencies whose long-distance trains have a regional route type in the data. Reports call their type "Other Long
  Distance".
- A **regional route** has one of the `regionalRouteTypes` and is no long-distance route, or it has the general route
  type "Railway" (100) and its agency is one of `regionalRailwayAgencies`. Reports call the type of the latter "Other
  Regional". The regional network leaves out some regional routes, see [NetworkDerivation.md](NetworkDerivation.md), "The
  regional network".
- The other routes of the type "Railway" are neither. Their agencies are the `otherRailwayAgencies`, see
  [GtfsData.md](GtfsData.md), "Route type 100 is a mixed bag".

All of this is defined in `RouteTypes.kt`.

## Route spans

Ideally a route would have all trips with the same stops, set apart by an hourly rhythm or an integer fraction of an
hour (30 mins, 20 mins, 15 min, 10 mins, etc). In practice, routes contain many odd trips, especially in the early or
late hours of the day when trips are cut short. This includes serving only part of a route, prolonging the route, or
serving more or fewer intermediate stops.

- **Regular** means having trips on the same weekday in at least `REGULAR_WEEKS` of the 7 weeks of our data. All trips
  of the route span count, or all trips of the route that use the line section. They may differ from week to week in
  time and stops, and also in ID, because the data often splits one train into several trips that run on a few days
  each.
- The **primary route span** of a route is its regular route span with the most trip days. If the route has no regular
  route span, it is the route span with the most trip days.
- The **main route spans** are the primary one and all route spans with at least `MIN_MAIN_TRIPS` trips on the same
  weekday in `REGULAR_WEEKS` weeks, counting both directions together. For long-distance routes,
  `MIN_MAIN_TRIPS_LONG_DISTANCE` are enough (provisional).

The number of routes by how many main route spans they have (all rail routes, from
[route_spans.csv](pipeline/data/reports/route_spans.csv) of 2026-12-28):

| Main route spans | 1 | 2 | 3 | 4 | 5 | 6 | 7 | Total |
|---|---|---|---|---|---|---|---|---|
| Long-distance routes | 109 | 21 | 5 | 3 | 0 | 0 | 0 | 138 |
| Other routes | 662 | 215 | 68 | 30 | 11 | 4 | 1 | 991 |
| All routes | 771 | 236 | 73 | 33 | 11 | 4 | 1 | 1129 |

The intermediate stops of the trips of a route span as well as their travel times might be different, so the route span
only carries statistics on them: min, median, and max for each, counted in trip days.

Route spans have no names of their own: the route spans of a route are told apart by naming their end points.

## Variants

Different routes often have the same short name. They are **variants** of each other if the stations where any of their
trips stop intersect. This extends transitively: two routes are also variants if a chain of variants connects them.
Variants are named with a suffix in the order of their trip days: "a", "b", "c", and so on (or "-1", "-2", … when the
short name already ends with a letter). Routes of the same short name that are no variants of each other are in
different regions. Each group of variants is numbered on its own, and a route without variants has no suffix.

## Typical stop sequence

The **typical stop sequence** of a route span is the most frequent sequence of stops between its two ends, counted in
trip days over all trips of its route that stop at both ends, each cut down to the part between them. So it counts
longer trips as well, but not shorter ones. The stations of a route span are those of its typical stop sequence.

## Directions

While a trip has a direction, we consider routes to be directionless. We normalize the main route spans of a route so
that their directions are consistent: the primary one starts at the end with the alphabetically earlier station name,
and the others have their common stations in the same order. If two of them have fewer than two stations in common, the
other trips of the route can link them. Route spans that nothing links to the primary one are normalized on their own in
the same way, starting from the one with the most trip days. (When displaying them to the user we might normalize in a
different way, for example putting the current station first, when showing all routes starting or ending at specific
station. In user-facing communication we also sometimes just use "route" when displaying the information of a main route
span.)

## Which main route spans are shown

This is decided in one place, for the hub stations page and the frontend alike (`listedSpans` in `Routes.kt`): of those
with the same route short name, route type and ends, only the one with the most trip days. The data often has the same
trains in several routes. Their suffixes are not compared, and a route left out keeps its suffix, so a letter can be
missing in the lists. In the data of the frontend, a route left out this way keeps its regular coverage.

## Hub stations

- A route (or main route span) is "connected" to the stations where it starts, stops or ends.
- The "rank" of a station is the number of main route spans starting or ending there. Berlin Hauptbahnhof gets a capital
  bonus: its rank is 20. (This is to signify its importance despite having mostly through traffic, as part of Berlin's
  multi-station through-running route concept.)
- A station is a "hub station" if
    - main route spans of several routes start or end there, or
    - main route spans of several routes are connected to it, and one of them is connected to no hub station of a higher
      rank.
- A route is "dangling" as long as it is connected to no hub station, while the hub stations are found from the highest
  rank down. A route that is still dangling in the end is an "isolated route". It shares no station with a main route
  span of another route.

Only hub stations of a higher rank count in the second rule, so that stations of similar size are treated alike: if a
dangling route runs from A to B, where another route stops but no other route ends, both A and B are hub stations.

Hub stations are ordered by rank, then by the number of routes stopping there, then by name. Each route is given the
direction from its end that comes first in this order to its other end, where a station that is no hub station comes
after all hub stations.

**Regional hub stations** are found by the same rules, but only from the main route spans of the regional routes (see
[NetworkDerivation.md](NetworkDerivation.md), "The regional network").

## The hub stations page

We made this page to validate that we can correctly group all the stop IDs that belong to a single station, at least for
the stations that are hubs in our network. As a side benefit, it also allows us to see the route names in a regional
context. Names like RE1 apply by regional transport authority and we don't have those authorities in the given data, so
the hub stations serve as a replacement (see [GtfsData.md](GtfsData.md), "Regional transport authorities").

The page lists the hub stations in the order described above. With each hub station we list the routes starting or
ending there, and below those the routes merely stopping at that station. The route is listed by its name (with the
suffix of a variant), route type, start and end station, and agency. Routes with the same short name, type and ends are
listed once, and a primary route span that is not regular is marked as "irregular". As a navigation aid, the station
names in routes are clickable.

And below all the hub stations we list all isolated routes.
