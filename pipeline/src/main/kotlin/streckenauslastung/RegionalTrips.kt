@file:Suppress("ktlint:standard:wrapping") // keeps inline SQL strings compact, see .editorconfig

package streckenauslastung

import java.nio.file.Path
import java.time.LocalDate
import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/** A regional trip longer than this is taken for a long-distance train that is missing in [agenciesNotRegional]. */
internal const val MAX_REGIONAL_TRIP_KM = 450

/** The seconds at which one trip arrives at and departs from each of its stops, and its days. */
internal class TimedTrip(val arrivals: List<Long>, val departures: List<Long>, val days: Long) {
    /** The seconds from leaving stop [from] to reaching stop [to], both given by index, in either order. */
    fun secs(from: Int, to: Int) = arrivals[maxOf(from, to)] - departures[minOf(from, to)]
}

/**
 * A trip of a regional route as loaded: its [stations], [times], whether its service has a weekly
 * group, and the [dates] on which it runs.
 */
internal class LoadedTrip(
    val routeId: String,
    val stations: List<String>,
    val times: TimedTrip,
    val weekly: Boolean,
    val dates: List<LocalDate>,
) {
    /** The same trip, but only on [some] of its dates. */
    fun on(some: List<LocalDate>) =
        LoadedTrip(routeId, stations, TimedTrip(times.arrivals, times.departures, some.size.toLong()), weekly, some)
}

/** The name and coordinates of a station; the coordinates are null if the data has none. */
internal class StationInfo(val name: String, val lat: Double?, val lon: Double?)

/**
 * The regional trips, routes and the stations of the rail data, the number of [untimed] trips left out, and the
 * [unknownRailwayAgencies]: those of the routes with [RouteType.isUnknownRailway].
 */
internal class RegionalInput(
    val trips: List<LoadedTrip>,
    val routes: Map<String, RouteInfo>,
    val stations: Map<String, StationInfo>,
    val untimed: Int,
    val unknownRailwayAgencies: Set<String> = emptySet(),
)

/**
 * Loads the trips of the regional routes that run on at least one day (see NetworkDerivation.md, "The regional
 * network"), with their stops mapped to stations as for the hub stations. Trips without an arrival or departure time at
 * some stop are left out, and so are those of the agencies [without].
 */
internal fun loadRegionalTrips(railDir: Path, without: Set<String> = excludedAgencies): RegionalInput {
    val railwayAgencies = sqlStrings(regionalRailwayAgencies)
    return loadTrips(railDir, """
        (r.route_type IN (${regionalRouteTypes.joinToString()})
         OR (r.route_type = $RAILWAY_ROUTE_TYPE AND r.agency_name IN ($railwayAgencies)))
        AND (coalesce(r.agency_name, '') IN (${sqlStrings(without)})) IS NOT TRUE
    """)
}

/** Loads the trips of the long-distance routes in the same way (see [RouteType.isLongDistance]). */
internal fun loadLongDistanceTrips(railDir: Path): RegionalInput = loadTrips(railDir, """
    r.route_type IN (${longDistanceRouteTypes.joinToString()})
    OR r.agency_name IN (${sqlStrings(longDistanceAgencies)})
""")

private fun sqlStrings(strings: Set<String>) = strings.joinToString { "'${it.replace("'", "''")}'" }.ifEmpty { "NULL" }

/** Loads the trips of the routes for which the SQL condition [routeCondition] on `rail_routes r` holds. */
private fun loadTrips(railDir: Path, routeCondition: String): RegionalInput {
    fun p(name: String) = sqlPath(railDir.resolve("$name.parquet"))

    fun secsList(array: java.sql.Array): List<Long>? =
        (array.array as Array<*>).map { (it as Number?)?.toLong() ?: return null }

    val trips = ArrayList<LoadedTrip>()
    var untimed = 0
    val stations = HashMap<String, StationInfo>()
    val routes = HashMap<String, RouteInfo>()
    val unknownAgencies = sortedSetOf<String>()

    openDuckDb().use { db ->
        createRailTables(db, railDir)
        db.forEachRow("""
            WITH weekly AS (
                SELECT service_id FROM ${p("calendar")}
                WHERE '1' IN (monday::VARCHAR, tuesday::VARCHAR, wednesday::VARCHAR, thursday::VARCHAR,
                              friday::VARCHAR, saturday::VARCHAR, sunday::VARCHAR)
            ), stops AS (
                SELECT trip_id,
                       list(station_id ORDER BY pos) AS stations,
                       list(arrival_secs ORDER BY pos) AS arrivals,
                       list(departure_secs ORDER BY pos) AS departures
                FROM trip_stops GROUP BY trip_id
            )
            SELECT t.route_id, s.stations, s.arrivals, s.departures, sd.num_days,
                   w.service_id IS NOT NULL AS weekly, sd.dates
            FROM ${p("trips")} t
            JOIN stops s USING (trip_id)
            JOIN service_days sd USING (service_id)
            JOIN rail_routes r USING (route_id)
            LEFT JOIN weekly w USING (service_id)
            WHERE $routeCondition
            ORDER BY t.route_id, t.trip_id
        """) { rs ->
            val arrivals = secsList(rs.getArray(3))
            val departures = secsList(rs.getArray(4))
            if (arrivals == null || departures == null) {
                untimed++
                return@forEachRow
            }
            trips += LoadedTrip(
                rs.getString(1),
                (rs.getArray(2).array as Array<*>).map { it.toString() },
                TimedTrip(arrivals, departures, rs.getLong(5)),
                rs.getBoolean(6),
                rs.getDates(7),
            )
        }
        db.forEachRow("SELECT route_id, short_name, route_type, agency_name, suffix FROM rail_routes") { rs ->
            val agency = rs.getString(4)
            val type = routeType(rs.getInt(3), agency)
            routes[rs.getString(1)] = RouteInfo(rs.getString(2) ?: "", type, agency, rs.getString(5))
            if (type.isUnknownRailway) unknownAgencies += agency ?: "(no agency)"
        }
        db.forEachRow("SELECT station_id, station_name, lat, lon FROM stations") { rs ->
            fun double(column: Int) = rs.getDouble(column).takeUnless { rs.wasNull() }
            stations[rs.getString(1)] = StationInfo(rs.getString(2), double(3), double(4))
        }
    }
    val used = trips.map { it.routeId }.toSet()
    return RegionalInput(trips, routes.filterKeys { it in used }, stations, untimed, unknownAgencies)
}

/** The [input] without the trips that have a hop with the decision [Decision.IGNORE], and without routes left empty. */
internal fun withoutIgnored(input: RegionalInput, decisions: Map<Hop, Decision>): RegionalInput {
    val ignored = decisions.filterValues { it == Decision.IGNORE }.keys
    if (ignored.isEmpty()) return input
    val trips = input.trips.filter { trip -> hops(trip.stations).none { it in ignored } }
    val routes = trips.map { it.routeId }.toSet()
    return RegionalInput(
        trips,
        input.routes.filterKeys { it in routes },
        input.stations,
        input.untimed,
        input.unknownRailwayAgencies,
    )
}

/** The distance between two stations as the crow flies, in kilometres; 0 if one of them has no coordinates. */
private fun km(a: StationInfo?, b: StationInfo?): Double {
    val (latA, lonA) = (a?.lat ?: return 0.0) to (a.lon ?: return 0.0)
    val (latB, lonB) = (b?.lat ?: return 0.0) to (b.lon ?: return 0.0)

    fun haversine(degrees: Double) = sin(Math.toRadians(degrees) / 2).pow(2)
    val cosines = cos(Math.toRadians(latA)) * cos(Math.toRadians(latB))
    return 2 * 6371 * asin(sqrt(haversine(latB - latA) + cosines * haversine(lonB - lonA)))
}

/** The length of a trip or path along [stations]: the sum of the distances between its stops as the crow flies. */
internal fun tripKm(stations: List<String>, infos: Map<String, StationInfo>): Double =
    stations.map { infos[it] }.filter { it?.lat != null && it.lon != null }.zipWithNext(::km).sum()

/** An error message for each trip group of [input] whose trips are longer than [maxKm], the longest first. */
internal fun overlongTrips(input: RegionalInput, maxKm: Int): List<String> =
    input.trips.groupBy { it.routeId to it.stations }
        .map { (key, trips) -> Triple(key, trips.size, tripKm(key.second, input.stations)) }
        .filter { (_, _, km) -> km > maxKm }
        .sortedByDescending { (_, _, km) -> km }
        .map { (key, trips, km) ->
            val (routeId, stations) = key
            val route = input.routes.getValue(routeId)
            val ends = listOf(stations.first(), stations.last()).joinToString(" – ") { input.stations[it]?.name ?: it }
            "${route.shortName} of ${route.agency} (route $routeId), $ends: ${km.roundToInt()} km, $trips trips"
        }
