@file:Suppress("ktlint:standard:wrapping") // keeps inline SQL strings compact, see .editorconfig

package streckenauslastung

import java.nio.file.Path
import java.time.LocalDate
import kotlin.math.abs

/** What runs on the same weekday in at least this many weeks is regular (see domain-model.md, "Timetable terms"). */
internal const val REGULAR_WEEKS = 5

/**
 * A main route span needs at least this many regular trips, unless it is the primary one (see domain-model.md,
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
        val half = (counts.values.sum() + 1) / 2
        val daysUpTo = values.runningFold(0L) { days, value -> days + counts.getValue(value) }.drop(1)
        values.getOrNull(daysUpTo.indexOfFirst { it >= half })
    }
}

/**
 * A main route span (see domain-model.md, "Timetable terms"). It has no name of its own, but is told apart by its two ends.
 * [stationIds] is its typical stop sequence, from its start to its end, and [stationNames] are their names.
 * [intermediateStops] and [travelSecs] are counted over the trips between its two ends, and [regularTrips]
 * is their number as given by the function of that name.
 */
internal class RouteSpan(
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
 * name of each station ID. The direction of the main route spans is consistent (see [turnedAround]); the primary one
 * starts at the end with the alphabetically earlier name.
 * The [suffix] is that of [RouteInfo].
 */
internal class Route(
    val id: String,
    val shortName: String,
    val type: RouteType,
    val groups: List<TripGroup>,
    stationNames: Map<String, String>,
    val agency: String? = null,
    suffix: String = "",
) {
    /** The name shown to users. */
    val name = shortName + suffix

    val tripDays = groups.sumOf { it.tripDays }

    /** The main route spans, the primary one first. */
    val mainSpans: List<RouteSpan> = run {
        fun name(station: String) = stationNames[station] ?: station
        val byName = compareBy(::name).thenBy { it }

        /** The two ends of a trip group, the one with the alphabetically earlier name first. */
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
        val minTrips = if (type.isLongDistance) MIN_MAIN_TRIPS_LONG_DISTANCE else MIN_MAIN_TRIPS
        val chosen = listOf(primary) +
            ranked.filter { it != primary && regularTripsOf.getValue(it) >= minTrips }
        val sequences = chosen.map { ends ->
            val (start, end) = ends
            typicalStopSequence(start, end, if (start == end) byEnds.getValue(ends) else groups)
        }
        val turned = turnedAround(sequences, groups.map { it.stationIds })
        chosen.mapIndexed { i, ends ->
            val own = byEnds.getValue(ends)
            val stops = HashMap<Long, Long>()
            val travel = HashMap<Long, Long>()
            for (group in own) {
                stops.merge(maxOf(group.stationIds.size - 2, 0).toLong(), group.tripDays, Long::plus)
                for ((secs, days) in group.travelSecs) travel.merge(secs, days, Long::plus)
            }
            val sequence = if (turned[i]) sequences[i].reversed() else sequences[i]
            RouteSpan(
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
 * The typical stop sequence from [start] to [end] (see domain-model.md, "Timetable terms") among [groups]. If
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

/**
 * Which of the [spans] of a route, given by their stop sequences, have to be turned around so that they all have a
 * consistent direction (see RoutesAndHubs.md, "Directions"). Two sequences are linked if they share at least two
 * stations, whose order tells whether they have the same direction. The stop sequences of all [trips] of the route only
 * serve to link route spans that are not linked among themselves. Of the route spans that are linked, the first one
 * keeps its direction.
 */
internal fun turnedAround(spans: List<List<String>>, trips: List<List<String>>): List<Boolean> {
    val sequences = spans + trips
    val linkedTo = IntArray(sequences.size) { it }
    val turned = BooleanArray(sequences.size)

    /** Links the first [count] sequences, the most similar ones first: later links never override earlier ones. */
    fun link(count: Int) {
        val links = (0 until count).flatMap { i -> (i + 1 until count).map { j -> i to j } }
            .map { (i, j) -> Triple(i, j, commonDirection(sequences[i], sequences[j])) }
            .filter { (_, _, direction) -> direction != 0 }
            .sortedByDescending { (_, _, direction) -> abs(direction) }
        for ((i, j, direction) in links) {
            val (kept, joined) = linkedTo[i] to linkedTo[j]
            if (kept == joined) continue
            val turn = (turned[i] != turned[j]) != (direction < 0)
            for (k in sequences.indices.filter { linkedTo[it] == joined }) {
                linkedTo[k] = kept
                turned[k] = turned[k] != turn
            }
        }
    }
    link(spans.size)
    if (spans.indices.any { linkedTo[it] != linkedTo[0] }) link(sequences.size)
    return spans.indices.map { i -> turned[i] != turned[spans.indices.first { linkedTo[it] == linkedTo[i] }] }
}

/**
 * The number of pairs of stations that [a] and [b] have in the same order minus those in opposite order. Stations
 * where one of them stops several times don't count.
 */
private fun commonDirection(a: List<String>, b: List<String>): Int {
    fun positions(stations: List<String>) =
        stations.indices.groupBy { stations[it] }.filterValues { it.size == 1 }.mapValues { it.value.single() }
    val inA = positions(a)
    val inB = positions(b)
    val shared = b.filter { it in inA && it in inB }.map { inA.getValue(it) }
    return shared.indices.sumOf { i -> (i + 1 until shared.size).sumOf { j -> shared[j].compareTo(shared[i]) } }
}

/** The rail routes and the names of their stations by station ID. */
internal class Routes(val routes: List<Route>, val stationNames: Map<String, String>)

/**
 * Loads the routes with the trip groups that run on at least one day, sorted by route_type, short name, suffix, then
 * route_id.
 */
internal fun loadRoutes(railDir: Path): Routes {
    class Row(val id: String, val info: RouteInfo, val groups: MutableList<TripGroup>)

    val rows = LinkedHashMap<String, Row>()
    val stationNames = HashMap<String, String>()
    openDuckDb().use { db ->
        createTripGroupTable(db, railDir, minDays = 1)
        db.forEachRow("""
            SELECT g.route_id, g.route_short_name, g.route_type, g.num_trip_days, g.station_ids, g.trip_travel_secs,
                   g.trip_days, g.trip_dates, r.agency_name, r.suffix
            FROM trip_groups g JOIN rail_routes r USING (route_id) WHERE g.num_trip_days > 0
            ORDER BY g.route_type, g.route_short_name, len(r.suffix), r.suffix, g.route_id, g.group_no
        """) { rs ->
            val row = rows.getOrPut(rs.getString(1)) {
                val agency = rs.getString(9)
                val info =
                    RouteInfo(rs.getString(2) ?: "", routeType(rs.getInt(3), agency), agency, rs.getString(10))
                Row(rs.getString(1), info, ArrayList())
            }
            val stationIds = (rs.getArray(5).array as Array<*>).map { it.toString() }
            val tripDays = (rs.getArray(7).array as Array<*>).map { (it as Number).toLong() }
            val travelSecs = HashMap<Long, Long>()
            (rs.getArray(6).array as Array<*>).forEachIndexed { i, secs ->
                if (secs != null) travelSecs.merge((secs as Number).toLong(), tripDays[i], Long::plus)
            }
            row.groups += TripGroup(stationIds, rs.getLong(4), rs.getDates(8).groupingBy { it }.eachCount(), travelSecs)
        }
        db.forEachRow("SELECT station_id, station_name FROM stations") { rs ->
            stationNames[rs.getString(1)] = rs.getString(2)
        }
    }
    val routes = rows.values.map {
        Route(it.id, it.info.shortName, it.info.type, it.groups, stationNames, it.info.agency, it.info.suffix)
    }
    return Routes(routes, stationNames)
}

/**
 * The main route spans to show, each with its route, in the order of [routes]. Of those with
 * the same route type, short name and ends, only the one with the most trip days is listed. Their short names are
 * compared without the suffix, which would tell apart the very routes that have the same trains.
 *
 * This is the only place that decides which route spans the hub stations page and the frontend show.
 */
internal fun listedSpans(routes: List<Route>): List<Pair<Route, RouteSpan>> {
    val spans = routes.flatMap { route -> route.mainSpans.map { route to it } }
    val listed = spans
        .groupBy { (route, span) ->
            Triple(route.type, route.shortName, setOf(span.stationIds.first(), span.stationIds.last()))
        }
        .values
        .map { same -> same.maxBy { (_, span) -> span.tripDays } }
        .toSet()
    return spans.filter { it in listed }
}
