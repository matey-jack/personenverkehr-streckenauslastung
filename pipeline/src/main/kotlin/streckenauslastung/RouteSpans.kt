@file:Suppress("ktlint:standard:wrapping") // keeps inline SQL strings compact, see .editorconfig

package streckenauslastung

import java.nio.file.Files
import java.nio.file.Path
import java.time.LocalDate
import java.util.Locale

/** What runs on the same weekday in at least this many weeks is regular (see spec.md, "Timetable terms"). */
internal const val REGULAR_WEEKS = 5

/**
 * A main route span needs at least this many regular trips, unless it is the primary one (see spec.md,
 * "Timetable terms").
 */
internal const val MIN_MAIN_TRIPS = 8

/** The same as [MIN_MAIN_TRIPS] for long-distance routes, whose trains run less often. */
internal const val MIN_MAIN_TRIPS_LONG_DISTANCE = 4

/**
 * The largest number of trips that is reached on the same weekday in at least [REGULAR_WEEKS] weeks, given
 * the number of trips on each date; 0 if there is no such weekday. It doesn't have to be the same trip each week.
 */
internal fun regularTrips(tripsOn: Map<LocalDate, Int>): Int = tripsOn.entries
    .groupBy({ it.key.dayOfWeek }, { it.value })
    .values
    .maxOfOrNull { ofWeekday -> ofWeekday.sortedDescending().getOrElse(REGULAR_WEEKS - 1) { 0 } } ?: 0

/** Adds up the number of trips on each date. */
internal fun Iterable<Map<LocalDate, Int>>.total(): Map<LocalDate, Int> = HashMap<LocalDate, Int>().also { total ->
    for (part in this) for ((date, trips) in part) total.merge(date, trips, Int::plus)
}

/**
 * The trips of a route that stop at the same [stationIds] in the same order, with their [tripDays] and
 * their number on each date.
 */
internal class TripGroup(
    val stationIds: List<String>,
    val tripDays: Long,
    val tripsOn: Map<LocalDate, Int>,
    val travelSecs: Map<Long, Long> = emptyMap(),
)

/** Values counted in trip days: for each value, its trip days. All three are null if there are no values. */
internal class Distribution(counts: Map<Long, Long>) {
    private val values = counts.keys.sorted()
    val min: Long? = values.firstOrNull()
    val max: Long? = values.lastOrNull()

    /** The value that half of the trip days do not exceed. */
    val median: Long? = run {
        var daysLeft = (counts.values.sum() + 1) / 2
        values.firstOrNull { value ->
            daysLeft -= counts.getValue(value)
            daysLeft <= 0
        }
    }
}

/**
 * A main route span (see spec.md, "Timetable terms"), with its own [id] and [shortName].
 * [stationIds] is its typical stop sequence, from its start to its end, and [stationNames] are their names.
 * [intermediateStops] and [travelSecs] are counted over the trips between its two ends, and [regularTrips]
 * is their number as given by the function of that name.
 */
internal class RouteSpan(
    val id: String,
    val shortName: String,
    val stationIds: List<String>,
    val stationNames: List<String>,
    val tripDays: Long,
    val regularTrips: Int,
    val intermediateStops: Distribution,
    val travelSecs: Distribution,
) {
    val firstStation get() = stationNames.first()
    val lastStation get() = stationNames.last()
    val isRegular get() = regularTrips > 0
}

/**
 * A GTFS route with its trip [groups], all of which run on at least one day. [stationNames] gives the
 * name of each station ID; the start of a route span is the end with the alphabetically earlier name.
 */
internal class Route(
    val id: String,
    val shortName: String,
    val type: Int,
    val groups: List<TripGroup>,
    stationNames: Map<String, String>,
    val agency: String? = null,
) {
    val tripDays = groups.sumOf { it.tripDays }

    /** The main route spans, the primary one first. */
    val mainSpans: List<RouteSpan> = run {
        fun name(station: String) = stationNames[station] ?: station
        val byName = compareBy(::name).thenBy { it }

        /** The two ends of a trip group, start first. */
        fun ends(group: TripGroup): Pair<String, String> {
            val (a, b) = group.stationIds.first() to group.stationIds.last()
            return if (byName.compare(a, b) <= 0) a to b else b to a
        }
        val byEnds = groups.groupBy(::ends)
        val tripDaysOf = byEnds.mapValues { (_, groups) -> groups.sumOf { it.tripDays } }
        val ranked = byEnds.keys.sortedWith(
            compareByDescending<Pair<String, String>> { tripDaysOf.getValue(it) }
                .thenBy(byName) { it.first }
                .thenBy(byName) { it.second },
        )
        val regularTripsOf = byEnds.mapValues { (_, groups) -> regularTrips(groups.map { it.tripsOn }.total()) }
        val primary = ranked.firstOrNull { regularTripsOf.getValue(it) > 0 } ?: ranked.first()
        val minTrips = if (isLongDistance(type, agency)) MIN_MAIN_TRIPS_LONG_DISTANCE else MIN_MAIN_TRIPS
        val chosen = listOf(primary) +
            ranked.filter { it != primary && regularTripsOf.getValue(it) >= minTrips }
        val suffixes = if (shortName.lastOrNull()?.isLetter() == true) {
            chosen.indices.map { "-${it + 1}" }
        } else {
            chosen.indices.map { "${'a' + it}" }
        }
        chosen.mapIndexed { i, ends ->
            val own = byEnds.getValue(ends)
            val stops = HashMap<Long, Long>()
            val travel = HashMap<Long, Long>()
            for (group in own) {
                stops.merge(maxOf(group.stationIds.size - 2, 0).toLong(), group.tripDays, Long::plus)
                for ((secs, days) in group.travelSecs) travel.merge(secs, days, Long::plus)
            }
            val sequence = typicalStopSequence(ends.first, ends.second, if (ends.first == ends.second) own else groups)
            RouteSpan(
                id = if (chosen.size == 1) id else "$id:${'a' + i}",
                shortName = if (chosen.size == 1) shortName else shortName + suffixes[i],
                stationIds = sequence,
                stationNames = sequence.map(::name),
                tripDays = tripDaysOf.getValue(ends),
                regularTrips = regularTripsOf.getValue(ends),
                intermediateStops = Distribution(stops),
                travelSecs = Distribution(travel),
            )
        }
    }
}

/**
 * The typical stop sequence from [start] to [end] (see spec.md, "Timetable terms") among [groups]. If
 * [start] and [end] are the same station, the [groups] are those of the route span itself, taken whole.
 */
internal fun typicalStopSequence(start: String, end: String, groups: List<TripGroup>): List<String> {
    val tripDays = LinkedHashMap<List<String>, Long>()
    for (group in groups) {
        val stations = group.stationIds
        val i = stations.indexOf(start)
        val j = stations.indexOf(end)
        if (i < 0 || j < 0) continue
        val part = when {
            start == end -> stations
            i < j -> stations.subList(i, j + 1)
            else -> stations.subList(j, i + 1).reversed()
        }
        tripDays.merge(part, group.tripDays, Long::plus)
    }
    // The station IDs as tie-breaker make the result the same on every run.
    return tripDays.entries
        .sortedWith(compareByDescending<Map.Entry<List<String>, Long>> { it.value }.thenBy { it.key.joinToString() })
        .first().key
}

/** The rail routes and the names of their stations by station ID. */
internal class Routes(val routes: List<Route>, val stationNames: Map<String, String>)

/** Loads the routes with the trip groups that run on at least one day, sorted by route_type, route_short_name, then route_id. */
internal fun loadRoutes(railDir: Path): Routes {
    class Row(val id: String, val info: RouteInfo, val groups: MutableList<TripGroup>)

    val rows = LinkedHashMap<String, Row>()
    val stationNames = HashMap<String, String>()
    openDuckDb().use { db ->
        createTripGroupTable(db, railDir, minDays = 1)
        db.forEachRow("""
            SELECT g.route_id, g.route_short_name, g.route_type, g.num_trip_days, g.station_ids, g.trip_travel_secs,
                   g.trip_days, g.trip_dates, r.agency_name
            FROM trip_groups g JOIN rail_routes r USING (route_id) WHERE g.num_trip_days > 0
            ORDER BY g.route_type, g.route_short_name, g.route_id, g.group_no
        """) { rs ->
            val row = rows.getOrPut(rs.getString(1)) {
                Row(rs.getString(1), RouteInfo(rs.getString(2) ?: "", rs.getInt(3), rs.getString(9)), ArrayList())
            }
            val stationIds = (rs.getArray(5).array as Array<*>).map { it.toString() }
            val tripDays = (rs.getArray(7).array as Array<*>).map { (it as Number).toLong() }
            val travelSecs = HashMap<Long, Long>()
            (rs.getArray(6).array as Array<*>).forEachIndexed { i, secs ->
                if (secs != null) travelSecs.merge((secs as Number).toLong(), tripDays[i], Long::plus)
            }
            row.groups += TripGroup(stationIds, rs.getLong(4), rs.getDates(8).groupingBy { it }.eachCount(), travelSecs)
        }
        db.forEachRow("SELECT station_id, station_name FROM station_names") { rs ->
            stationNames[rs.getString(1)] = rs.getString(2)
        }
    }
    val routes = rows.values.map {
        Route(it.id, it.info.shortName, it.info.type, it.groups, stationNames, it.info.agency)
    }
    return Routes(routes, stationNames)
}

/**
 * Writes the main route spans of all rail routes (see spec.md, "Timetable terms").
 *
 * Output CSV columns: route_id and route_short_name (with the suffixes of the route span, if the
 * route has several), route_type, then for the route span:
 *  - `is_primary`: whether it is the primary one, which is also the first one listed;
 *  - `regular_trips`: the largest number of its trips on the same weekday in at least [REGULAR_WEEKS] weeks, 0 if
 *    it is not regular;
 *  - `share`: its share of the route's trip days (0 to 1);
 *  - `num_trip_days`;
 *  - `min_stops_between`, `median_stops_between`, `max_stops_between`: of its trips;
 *  - `min_travel_mins`, `median_travel_mins`, `max_travel_mins`: of its trips, empty if they have no times;
 *  - first_station, last_station, stations (" > "-separated station names): of its typical stop sequence.
 *
 * Rows are sorted by route_type, route_short_name, then route_id.
 */
fun routeSpans(railDir: Path, outFile: Path) {
    outFile.toAbsolutePath().parent?.let { Files.createDirectories(it) }
    val routes = loadRoutes(railDir).routes
    Files.newBufferedWriter(outFile).use { out ->
        out.write(
            "route_id,route_short_name,route_type,is_primary,regular_trips,share,num_trip_days," +
                "min_stops_between,median_stops_between,max_stops_between," +
                "min_travel_mins,median_travel_mins,max_travel_mins,first_station,last_station,stations\n",
        )
        for (route in routes) {
            for ((i, span) in route.mainSpans.withIndex()) {
                val share = fraction(span.tripDays.toDouble() / route.tripDays)
                val stops = span.intermediateStops.let { listOf(it.min, it.median, it.max) }
                val secs = span.travelSecs.let { listOf(it.min, it.median, it.max) }
                val mins = secs.map { it?.let(::roundedMinutes) }
                val stations = listOf(span.firstStation, span.lastStation, span.stationNames.joinToString(" > "))
                val about = listOf(span.id, span.shortName, route.type, i == 0, span.regularTrips, share, span.tripDays)
                val row = about + stops + mins + stations
                out.write(row.joinToString(",") { csvField(it?.toString() ?: "") } + "\n")
            }
        }
    }
    val withSeveral = routes.count { it.mainSpans.size > 1 }
    val irregular = routes.count { !it.mainSpans.first().isRegular }
    println(
        "%,d routes, %,d of them with several main route spans, %,d without a regular route span -> %s"
            .format(routes.size, withSeveral, irregular, outFile),
    )
}

private fun roundedMinutes(secs: Long) = (secs + 30) / 60

internal fun fraction(value: Double) = "%.2f".format(Locale.ROOT, value)

internal fun csvField(value: String) =
    if (value.any { it in ",\"\n\r" }) "\"" + value.replace("\"", "\"\"") + "\"" else value

fun main(args: Array<String>) {
    require(args.size == 2) { "usage: RouteSpans <rail-parquet-dir> <out-csv>" }
    routeSpans(Path.of(args[0]), Path.of(args[1]))
}
