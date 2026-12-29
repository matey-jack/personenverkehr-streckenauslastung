@file:Suppress("ktlint:standard:wrapping") // keeps inline SQL strings compact, see .editorconfig

package streckenauslastung

import java.nio.file.Path
import java.sql.Connection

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

/**
 * The short name (after `routeNameFixes`), route type and agency name of a route, and the [suffix] that tells it apart
 * from its variants (see [routeSuffixes]).
 */
internal class RouteInfo(val shortName: String, val type: RouteType, val agency: String?, val suffix: String = "") {
    /** The name shown to users. */
    val name get() = shortName + suffix
}

/** What the suffix of a route depends on: its short name, its trip days and the stations where any of its trips stops. */
internal class RouteStops(val id: String, val shortName: String, val tripDays: Long, val stationIds: Set<String>)

/**
 * The suffix of each route that has variants, by route ID (see spec.md, "Details of routes and route spans"): routes
 * with the same short name are variants if they share a station, directly or through other variants. A route without a
 * short name gets none.
 */
internal fun routeSuffixes(routes: List<RouteStops>): Map<String, String> {
    val suffixes = HashMap<String, String>()
    for ((shortName, sameName) in routes.filter { it.shortName.isNotEmpty() }.groupBy { it.shortName }) {
        var groups = emptyList<List<RouteStops>>()
        for (route in sameName) {
            val (touching, others) = groups.partition { group ->
                group.any { variant -> variant.stationIds.any { it in route.stationIds } }
            }
            groups = others + listOf(touching.flatten() + route)
        }
        for (variants in groups.filter { it.size > 1 }) {
            variants.sortedWith(compareBy({ -it.tripDays }, { it.id })).forEachIndexed { i, route ->
                suffixes[route.id] = if (shortName.last().isLetter()) "-${i + 1}" else letters(i)
            }
        }
    }
    return suffixes
}

/** The letters numbering the variant at [index]: a, b, …, z, aa, ab, … */
private fun letters(index: Int): String = (if (index < 26) "" else letters(index / 26 - 1)) + ('a' + index % 26)

/**
 * The data pre-processing that all steps share (see pipeline/spec.md, "Data pre-processing"). Creates the tables
 *  - `station_of`: the `station_id` of each `stop_id`;
 *  - `stations` (station_id, station_name, lat, lon), with coordinates only for the IDs in `station_of`: those of the
 *    station's own stop or, if the data has none, the mean of its parts;
 *  - `rail_routes` (route_id, short_name, route_type, agency_name, suffix), with the suffix of [routeSuffixes], '' for a
 *    route without variants;
 *  - `trip_stops` (trip_id, pos, station_id, arrival_secs, departure_secs): the stops of each trip in the order of
 *    `pos`. Several stops in a row at the same station are one, from the first arrival to the last departure;
 *  - `service_days` (service_id, num_days, dates).
 */
internal fun createRailTables(db: Connection, railDir: Path) {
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
        CREATE TABLE stations AS
        WITH names AS (
            SELECT own_id AS station_id,
                   coalesce(
                       any_value(fixed_name),
                       ${normalizedName("coalesce(min(stop_name) FILTER (stop_id = own_id), min(stop_name))")}
                   ) AS station_name
            FROM station_of LEFT JOIN (VALUES $fixedNames) fixed(own_id, fixed_name) USING (own_id)
            GROUP BY own_id
        ), coordinates AS (
            SELECT so.station_id,
                   coalesce(avg(TRY_CAST(s.stop_lat AS DOUBLE)) FILTER (s.stop_id = so.station_id), avg(TRY_CAST(s.stop_lat AS DOUBLE))) AS lat,
                   coalesce(avg(TRY_CAST(s.stop_lon AS DOUBLE)) FILTER (s.stop_id = so.station_id), avg(TRY_CAST(s.stop_lon AS DOUBLE))) AS lon
            FROM station_of so JOIN ${p("stops")} s USING (stop_id)
            GROUP BY so.station_id
        )
        SELECT station_id, coalesce(station_name, station_id) AS station_name, lat, lon
        FROM names FULL JOIN coordinates USING (station_id)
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
    addRouteSuffixes(db, railDir)
}

/** Adds the column `suffix` to `rail_routes`. It is computed from all rail routes, so that it is the same in every step. */
private fun addRouteSuffixes(db: Connection, railDir: Path) {
    val routes = ArrayList<RouteStops>()
    db.forEachRow("""
        WITH running AS (
            SELECT t.route_id, t.trip_id, sd.num_days
            FROM ${sqlPath(railDir.resolve("trips.parquet"))} t JOIN service_days sd USING (service_id)
        ), days AS (
            SELECT route_id, sum(num_days)::BIGINT AS trip_days FROM running GROUP BY route_id
        ), stops AS (
            SELECT route_id, list(DISTINCT station_id) AS station_ids
            FROM running JOIN trip_stops USING (trip_id) GROUP BY route_id
        )
        SELECT route_id, coalesce(short_name, ''), trip_days, station_ids
        FROM rail_routes JOIN days USING (route_id) JOIN stops USING (route_id)
    """) { rs ->
        val stationIds = (rs.getArray(4).array as Array<*>).map { it.toString() }.toSet()
        routes += RouteStops(rs.getString(1), rs.getString(2), rs.getLong(3), stationIds)
    }
    db.exec("ALTER TABLE rail_routes ADD COLUMN suffix VARCHAR DEFAULT ''")
    db.prepareStatement("UPDATE rail_routes SET suffix = ? WHERE route_id = ?").use { update ->
        for ((id, suffix) in routeSuffixes(routes)) {
            update.setString(1, suffix)
            update.setString(2, id)
            update.executeUpdate()
        }
    }
}
