@file:Suppress("ktlint:standard:wrapping") // keeps inline SQL strings compact, see .editorconfig

package streckenauslastung

import java.nio.file.Files
import java.nio.file.Path
import java.sql.Connection

/**
 * Data exploration, first task (see pipeline/ReadMe-development.md, "Data exploration"):
 * for each rail route, group its trips by the stations they serve and count the trips per group.
 *
 * Choices made here (to be reviewed):
 *  - Stops are mapped to their station, so that the same train using a different platform still
 *    falls into the same group. The station is the parent station if the stop has one. Many
 *    platform-level stops have none; their station is the station part of the stop ID, the first
 *    three components of IDs like `de:13076:4782:1:1` or `de:13076:4782_G`.
 *  - A group is defined by the *ordered sequence* of stations, so both directions of a line
 *    are separate groups.
 *
 * Output CSV columns: route_id, route_short_name, route_type, group_no, num_stops, num_trips,
 * first_station, last_station, stations (" > "-separated station names).
 *
 * Within a route, groups are numbered (group_no) by most trips first, then most stops; ties are
 * broken alphabetically by first station, then by the full station list (and finally by station
 * IDs, for same-named stations), so the numbering is the same on every run.
 * Rows are sorted by route_type, route_short_name, then route_id and group_no.
 *
 * [topFile] gets the same columns without group_no, but only the most frequent group
 * (group_no 1) of each route.
 */
fun tripGroups(railDir: Path, outFile: Path, topFile: Path) {
    for (f in listOf(outFile, topFile)) f.toAbsolutePath().parent?.let { Files.createDirectories(it) }
    openDuckDb().use { db ->
        createTripGroupTable(db, railDir)
        val order = "ORDER BY route_type, route_short_name, route_id, group_no"
        db.exec("""
            COPY (SELECT * EXCLUDE (station_ids, num_trip_days, trip_travel_secs, trip_days, trip_dates) FROM trip_groups $order)
            TO ${sqlPath(outFile)} (FORMAT csv, HEADER)
        """)
        db.exec("""
            COPY (
                SELECT * EXCLUDE (station_ids, num_trip_days, trip_travel_secs, trip_days, trip_dates, group_no)
                FROM trip_groups WHERE group_no = 1 $order
            )
            TO ${sqlPath(topFile)} (FORMAT csv, HEADER)
        """)
        val routes = db.queryLong("SELECT count(DISTINCT route_id) FROM trip_groups")
        val groups = db.queryLong("SELECT count(*) FROM trip_groups")
        println("%,d routes, %,d trip groups -> %s, %s".format(routes, groups, outFile, topFile))
    }
}

/** Names given to stations by station ID, in place of those in the data (see pipeline/gtfs_findings.md, "Station names"). */
private val stationNameFixes = mapOf(
    "de:08111:6115" to "Stuttgart Hbf",
    "de:08111:6118" to "Stuttgart Hbf (tief)",
    "de:09162:6" to "München Hbf (tief)",
    "de:09162:5" to "München Ostbahnhof",
    "de:09162:10" to "München Pasing",
    "de:09185:90261" to "Brunnen(Oberbayern)",
)

/** Short names given to routes by route_id, in place of those in the data (see pipeline/gtfs_findings.md, "Route names"). */
private val routeNameFixes = mapOf(
    "7149172_106" to "RE21", // RB21 of Erfurter Bahn Express, Erfurt – Gera
)

/**
 * Each station ID on the left counts as the station on the right (see pipeline/gtfs_findings.md, "A station
 * can have several station IDs").
 */
private val stationParts = mapOf(
    "de:08111:6118" to "de:08111:6115", // Stuttgart Hbf (tief)
    "de:09162:6" to "de:09162:100", // München Hbf (U, Tram)
    "de:06412:7010" to "de:06412:10", // Frankfurt (Main) Hbf tief
    "de:14713:8098205" to "de:14713:8010205", // Leipzig Hbf
    "de:11000:900003200" to "de:11000:900003201", // Berlin Hbf
    "de:13003:899" to "de:13003:1489", // Rostock Hbf
    "de:02000:80953" to "de:02000:8002553", // Altona, part of Hamburg-Altona
    "de:02000:49950" to "de:02000:8000147", // Harburg, part of Hamburg-Harburg
    "de:13072:295" to "de:13072:2295", // Güstrow Bahnhof
    "de:13073:11256" to "de:13073:10310", // Altefähr Bahnhof
    "de:13003:840" to "de:13003:795", // Rostock Lichtenhagen
    "ch:23005:6" to "ch:1:sloid:90", // Basel Bad Bf (FlixTrain)
    "de:01054:66969" to "de:01054:66926", // Niebüll neg
)

/**
 * The SQL expression for the station name given the stop name [stopName]: without an "S " or "S+U "
 * in front, and with "Hbf" for "Hauptbahnhof" and no comma before it.
 */
private fun normalizedName(stopName: String) =
    """regexp_replace(regexp_replace(regexp_replace($stopName, '^S(\+U)? ', ''), 'Hauptbahnhof', 'Hbf', 'g'), ', Hbf', ' Hbf', 'g')"""

/** The short name (after `routeNameFixes`), route type and agency name of a route. */
internal class RouteInfo(val shortName: String, val type: Int, val agency: String?) {
    val isLongDistance get() = isLongDistance(type, agency)
}

/** The route types of long-distance routes (see spec.md, "Timetable terms"). */
internal val longDistanceRouteTypes = 101..103

/** The agencies whose trains are long-distance ones, although they have a regional route type. */
internal val longDistanceAgencies = setOf("European Sleeper", "WESTbahn")

/** Whether a route is a long-distance one (see spec.md, "Timetable terms"). */
internal fun isLongDistance(type: Int, agency: String?) =
    type in longDistanceRouteTypes || agency in longDistanceAgencies

/**
 * The data pre-processing that all steps share (see pipeline/spec.md, "Data pre-processing").
 *
 * Creates the table `trip_groups` with the columns of the trip groups CSV plus
 *  - `station_ids`: the list of station IDs behind the `stations` names;
 *  - `num_trip_days`: the trips of the group, each counted once per day it runs;
 *  - `trip_travel_secs`, `trip_days`: for each trip of the group, the seconds from its first
 *    departure to its last arrival and the number of days it runs;
 *  - `trip_dates`: the dates on which the trips run, each date once per trip running on it;
 * and the tables
 *  - `station_of`: the `station_id` of each `stop_id`;
 *  - `station_names` (station_id, station_name);
 *  - `rail_routes` (route_id, short_name, route_type, agency_name);
 *  - `trip_stops` (trip_id, pos, station_id, arrival_secs, departure_secs): the stops of each trip in the order of
 *    `pos`. Several stops in a row at the same station are one, from the first arrival to the last departure;
 *  - `service_days` (service_id, num_days, dates).
 *
 * Trips running on fewer than [minDays] days are left out.
 */
fun createTripGroupTable(db: Connection, railDir: Path, minDays: Int = 0) {
    fun p(name: String) = sqlPath(railDir.resolve("$name.parquet"))
    val parts = stationParts.entries.joinToString { (part, station) -> "('$part', '$station')" }
    // own_id is the station ID as the data gives it, station_id that of the station it is a part of.
    db.exec("""
        CREATE TABLE station_of AS
        SELECT stop_id, stop_name, own_id, coalesce(whole_id, own_id) AS station_id
        FROM (
            SELECT *, coalesce(nullif(regexp_extract(parent_or_self, '^[a-z]{2}:[0-9]+:[0-9]+'), ''), parent_or_self) AS own_id
            FROM (SELECT *, coalesce(nullif(parent_station, ''), stop_id) AS parent_or_self FROM ${p("stops")})
        ) LEFT JOIN (VALUES $parts) parts(own_id, whole_id) USING (own_id)
    """)
    val fixedNames = stationNameFixes.entries.joinToString { (id, name) -> "('$id', '$name')" }
    db.exec("""
        CREATE TABLE station_names AS
        SELECT own_id AS station_id,
               coalesce(
                   any_value(fixed_name),
                   ${normalizedName("coalesce(min(stop_name) FILTER (stop_id = own_id), min(stop_name))")}
               ) AS station_name
        FROM station_of LEFT JOIN (VALUES $fixedNames) fixed(own_id, fixed_name) USING (own_id)
        GROUP BY own_id
    """)
    val fixedRouteNames = routeNameFixes.entries.joinToString { (id, name) -> "('$id', '$name')" }
    db.exec("""
        CREATE TABLE rail_routes AS
        SELECT r.route_id, coalesce(fixed.short_name, r.route_short_name) AS short_name, r.route_type, ag.agency_name
        FROM ${p("routes")} r
        LEFT JOIN (VALUES $fixedRouteNames) fixed(route_id, short_name) USING (route_id)
        LEFT JOIN ${p("agency")} ag USING (agency_id)
    """)
    db.exec("""
        CREATE TABLE trip_stops AS
        WITH stops AS (
            SELECT st.trip_id, st.stop_sequence, so.station_id, st.arrival_secs, st.departure_secs,
                   lag(so.station_id) OVER (PARTITION BY st.trip_id ORDER BY st.stop_sequence) AS previous_id
            FROM ${p("stop_times")} st JOIN station_of so USING (stop_id)
        ), numbered AS (
            SELECT *, count(*) FILTER (station_id IS DISTINCT FROM previous_id)
                          OVER (PARTITION BY trip_id ORDER BY stop_sequence) AS pos
            FROM stops
        )
        SELECT trip_id, pos, any_value(station_id) AS station_id,
               first(arrival_secs ORDER BY stop_sequence) AS arrival_secs,
               last(departure_secs ORDER BY stop_sequence) AS departure_secs
        FROM numbered GROUP BY trip_id, pos
    """)
    db.exec("""
        CREATE TABLE trip_seq AS
        SELECT trip_id, list(station_id ORDER BY pos) AS stations,
               max(arrival_secs) - min(departure_secs) AS travel_secs
        FROM trip_stops GROUP BY trip_id
    """)
    // The days a service runs: its weekdays between start_date and end_date, minus the removed
    // dates (exception_type 2), plus the added ones (exception_type 1).
    db.exec("""
        CREATE TABLE service_days AS
        WITH regular AS (
            SELECT service_id, weekdays, unnest(generate_series(first_day, last_day, INTERVAL 1 DAY))::DATE AS day
            FROM (
                SELECT service_id,
                       [monday, tuesday, wednesday, thursday, friday, saturday, sunday] AS weekdays,
                       strptime(start_date, '%Y%m%d') AS first_day,
                       strptime(end_date, '%Y%m%d') AS last_day
                FROM ${p("calendar")}
            )
        ), exceptions AS (
            SELECT service_id, strptime(date, '%Y%m%d')::DATE AS day, exception_type::INTEGER AS exception_type
            FROM ${p("calendar_dates")}
        ), days AS (
            (
                SELECT service_id, day FROM regular WHERE weekdays[isodow(day)]::INTEGER = 1
                EXCEPT
                SELECT service_id, day FROM exceptions WHERE exception_type = 2
            )
            UNION
            SELECT service_id, day FROM exceptions WHERE exception_type = 1
        )
        SELECT service_id, count(*) AS num_days, list(day ORDER BY day) AS dates FROM days GROUP BY service_id
    """)
    db.exec("""
        CREATE TABLE groups AS
        SELECT row_number() OVER () AS gid, t.route_id, ts.stations, count(*) AS num_trips,
               coalesce(sum(sd.num_days), 0)::BIGINT AS num_trip_days,
               list(ts.travel_secs) AS trip_travel_secs, list(coalesce(sd.num_days, 0)) AS trip_days,
               flatten(list(coalesce(sd.dates, []))) AS trip_dates
        FROM ${p("trips")} t JOIN trip_seq ts USING (trip_id) LEFT JOIN service_days sd USING (service_id)
        WHERE coalesce(sd.num_days, 0) >= $minDays
        GROUP BY t.route_id, ts.stations
    """)
    db.exec("""
        CREATE TABLE group_names AS
        WITH u AS (
            SELECT gid, unnest(stations) AS station_id, generate_subscripts(stations, 1) AS pos FROM groups
        )
        SELECT u.gid,
               string_agg(s.station_name, ' > ' ORDER BY u.pos) AS stations,
               arg_min(s.station_name, u.pos) AS first_station,
               arg_max(s.station_name, u.pos) AS last_station
        FROM u JOIN station_names s USING (station_id)
        GROUP BY u.gid
    """)
    db.exec("""
        CREATE TABLE trip_groups AS
        SELECT g.route_id, r.short_name AS route_short_name, r.route_type,
               row_number() OVER (
                   PARTITION BY g.route_id
                   -- name and id tie-breakers make group_no deterministic (e.g. both directions of a line)
                   ORDER BY g.num_trips DESC, len(g.stations) DESC, n.first_station, n.stations, g.stations
               ) AS group_no,
               len(g.stations) AS num_stops,
               g.num_trips,
               n.first_station, n.last_station, n.stations,
               g.stations AS station_ids, g.num_trip_days, g.trip_travel_secs, g.trip_days, g.trip_dates
        FROM groups g
        JOIN rail_routes r USING (route_id)
        JOIN group_names n USING (gid)
    """)
}

fun main(args: Array<String>) {
    require(args.size == 3) { "usage: TripGroups <rail-parquet-dir> <out-csv> <top-out-csv>" }
    tripGroups(Path.of(args[0]), Path.of(args[1]), Path.of(args[2]))
}
