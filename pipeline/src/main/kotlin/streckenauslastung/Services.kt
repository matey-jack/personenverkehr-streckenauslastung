package streckenauslastung

import kotlinx.serialization.Serializable
import java.time.LocalDate
import java.util.EnumMap

/** A route of the regional network with its regular [coverage]: the parts of lines, sorted, disjoint and with from < to. */
internal class ServiceRoute(val id: String, val info: RouteInfo, val coverage: List<LineRun>)

/** A main route span of the route at index [route], with its [stations] (typical stop sequence) and [path] (null if unconnectable). */
internal class ServiceSpan(val route: Int, val tripDays: Long, val stations: List<String>, val path: List<LineRun>?)

/**
 * The services on the regional network: its [routes], their main route [spans], the regional [hubs], the
 * warnings about the paths and, for each outcome, the number of distinct hops pathed with it.
 */
internal class Services(
    val routes: List<ServiceRoute>,
    val spans: List<ServiceSpan>,
    val hubs: List<Hub>,
    val warnings: List<NetworkWarning>,
    val outcomes: Map<PathOutcome, Int>,
)

/**
 * Finds the paths of the stop [patterns] and of the main route spans on the [network] (see
 * pipeline/spec.md, "Finding the path of a trip"), the regular coverage of the routes and the regional hub stations.
 * No warning is given for the hops of stop patterns that the 10-date rule leaves out, as they often have no path.
 */
internal fun deriveServices(
    input: RegionalInput,
    patterns: List<StopPattern>,
    network: Network,
    finder: PathFinder,
): Services {
    val allHops = HashMap<Hop, TravelTimes>()
    val routeHops = HashMap<String, HashMap<Hop, TravelTimes>>()
    for (trip in input.trips) {
        for (i in 0 until trip.stations.size - 1) {
            val h = hop(trip.stations[i], trip.stations[i + 1])
            val secs = trip.times.secs(i, i + 1)
            allHops.getOrPut(h) { TravelTimes() }.add(secs, trip.times.days)
            routeHops.getOrPut(trip.routeId) { HashMap() }.getOrPut(h) { TravelTimes() }.add(secs, trip.times.days)
        }
    }
    val warnings = LinkedHashMap<Pair<WarningKind, List<String>>, NetworkWarning>()
    val doubts = LinkedHashMap<Pair<WarningKind, Hop>, HopDoubt>()
    val outcomes = EnumMap<PathOutcome, MutableSet<Hop>>(PathOutcome::class.java)
    val sectionsUsed = HashSet<Hop>()

    fun warn(kind: WarningKind, stations: List<String>, involved: () -> List<Involved>) {
        val key = kind to stations
        if (key !in warnings) warnings[key] = NetworkWarning(kind, stations, involved())
    }

    fun hopsInvolved(stations: List<String>) =
        Involved(stations, stations.zipWithNext { a, b -> allHops.getValue(hop(a, b)) })

    fun wayInvolved(way: Way) =
        Involved(way.stations, way.stations.zipWithNext { a, b -> network.sections.getValue(hop(a, b)) })

    /**
     * The path along [stations], and whether all of its hops are connected; [timesOf] gives the travel times of a
     * hop. There are no warnings for the hops [unwarned]. The travel times of the hops in doubt are collected for
     * the warnings if the path is that of a [stopPattern], as the main route spans have the same trips again.
     */
    fun pathOf(
        stations: List<String>,
        unwarned: Set<Hop>,
        stopPattern: Boolean,
        timesOf: (Hop) -> TravelTimes,
    ): Pair<List<LineRun>, Boolean> {
        val runs = ArrayList<LineRun>()
        var connected = true
        for ((x, y) in stations.zipWithNext()) {
            val h = hop(x, y)
            val times = timesOf(h)
            val found = finder.path(x, y, times.median())
            outcomes.getOrPut(found.outcome) { HashSet() } += h
            if (h in network.sections) sectionsUsed += h
            val kind = when (found.outcome) {
                PathOutcome.AMBIGUOUS, PathOutcome.AMBIGUOUS_SECTION -> WarningKind.AMBIGUOUS_PATHING
                PathOutcome.TOO_SLOW -> WarningKind.NO_SLOW_WAY
                PathOutcome.TOO_FAST -> WarningKind.NO_FAST_WAY
                PathOutcome.NO_MATCH -> WarningKind.NO_MATCHING_WAY
                PathOutcome.UNCONNECTABLE -> WarningKind.UNCONNECTABLE
                PathOutcome.SECTION, PathOutcome.MATCHED -> null
            }
            if (kind != null && h !in unwarned && (stopPattern || kind to h !in doubts)) {
                val doubt = doubts.getOrPut(kind to h) { HopDoubt() }
                doubt.times.add(times)
                for (way in found.candidates) {
                    val fromA = if (x == h.a) way.stations else way.stations.reversed()
                    doubt.ways.putIfAbsent(fromA, way)
                }
            }
            val way = found.way
            if (way == null) connected = false else runs += way.runs
        }
        val path = joinRuns(runs)
        val sections = finder.sections(path)
        val twice = sections.groupingBy { it }.eachCount().filterValues { it > 1 }.keys.firstOrNull()
        if (twice != null && hops(stations).none { it in unwarned }) {
            warn(WarningKind.REVERSAL, listOf(twice.a, twice.b)) { listOf(hopsInvolved(stations)) }
        }
        return path to connected
    }

    // For each route, the number of its trips on each date over each section that it uses.
    val usage = HashMap<String, HashMap<LineRun, HashMap<LocalDate, Int>>>()
    for (pattern in patterns) {
        val (path, _) = pathOf(pattern.stations, network.leftOut, stopPattern = true, pattern.hopTimes::getValue)
        val ofRoute = usage.getOrPut(pattern.routeId) { HashMap() }
        for (section in singleSections(path)) {
            val tripsOn = ofRoute.getOrPut(section) { HashMap() }
            for ((date, trips) in pattern.tripsOn) tripsOn.merge(date, trips, Int::plus)
        }
    }
    val unused = network.sections.keys - sectionsUsed
    check(unused.isEmpty()) { "line sections that are the path of no hop: $unused" }

    val stationNames = input.stations.mapValues { it.value.name }
    val tripsByRoute = input.trips.groupBy { it.routeId }
    val routeIds = tripsByRoute.keys.sortedWith(
        compareBy<String> { input.routes.getValue(it).type.code }
            .thenBy { input.routes.getValue(it).shortName }
            .thenBy { input.routes.getValue(it).suffix.length }
            .thenBy { input.routes.getValue(it).suffix }
            .thenBy { it },
    )
    val routes = ArrayList<ServiceRoute>()
    val gtfsRoutes = ArrayList<Route>()
    val spans = ArrayList<ServiceSpan>()
    for (id in routeIds) {
        val info = input.routes.getValue(id)
        routes += ServiceRoute(id, info, regularCoverage(usage.getValue(id)))
        val groups = tripsByRoute.getValue(id).groupBy { it.stations }.map { (stations, trips) ->
            val travelSecs = HashMap<Long, Long>()
            for (trip in trips) {
                travelSecs.merge(trip.times.secs(0, stations.lastIndex), trip.times.days, Long::plus)
            }
            TripGroup(stations, trips.sumOf { it.times.days }, tripsOn(trips), travelSecs)
        }
        gtfsRoutes += Route(id, info.shortName, info.type, groups, stationNames, info.agency, info.suffix)
    }
    val indexOf = routeIds.withIndex().associate { (index, id) -> id to index }
    for ((route, span) in listedSpans(gtfsRoutes)) {
        val hopsOfRoute = routeHops.getValue(route.id)
        val (path, connected) = pathOf(span.stationIds, emptySet(), stopPattern = false, hopsOfRoute::getValue)
        spans +=
            ServiceSpan(indexOf.getValue(route.id), span.tripDays, span.stationIds, path.takeIf { connected })
    }
    for ((key, doubt) in doubts) {
        val (kind, h) = key
        val ends = listOf(h.a, h.b)
        warn(kind, ends) { hopInvolved(ends, allHops.getValue(h), doubt.times) + doubt.ways.values.map(::wayInvolved) }
    }
    val hubs = hubOverview(listedRoutes(gtfsRoutes), stationNames).hubs
    return Services(routes, spans, hubs, warnings.values.toList(), outcomes.mapValues { it.value.size })
}

/** A hop with a doubtful path: the travel times of the trips concerned, and the ways found, by their stations. */
private class HopDoubt {
    val times = TravelTimes()
    val ways = LinkedHashMap<List<String>, Way>()
}

/** The line sections that [path] uses, each once and as a run with from < to. */
private fun singleSections(path: List<LineRun>): Set<LineRun> = path.flatMap { (line, from, to) ->
    (minOf(from, to) until maxOf(from, to)).map { LineRun(line, it, it + 1) }
}.toSet()

/**
 * The sections of [usage] with regular trips (see spec.md, "Timetable terms"), given the number of trips on each
 * date, with neighbouring sections joined.
 */
internal fun regularCoverage(usage: Map<LineRun, Map<LocalDate, Int>>): List<LineRun> =
    joinRuns(usage.filterValues { regularTrips(it) > 0 }.keys.sortedWith(compareBy({ it.line }, { it.from })))

/** The parameters the paths are found with. */
@Serializable
internal class ServicesSource(val pathCandidates: Int, val passSavingSecs: Long)

/** The version of the network file that a services file refers to. */
@Serializable
internal class NetworkReference(val version: Int)

/** The routes, as columns: one entry per route. */
@Serializable
internal class ServiceRoutes(
    val id: List<String>,
    val name: List<String>,
    val type: List<Int>,
    val agency: List<String?>,
    val coverage: List<List<Int>>,
)

/** The main route spans, as columns: one entry per main route span. */
@Serializable
internal class ServiceRouteSpans(
    val route: List<Int>,
    val tripDays: List<Long>,
    val stops: List<List<Int?>>,
    val path: List<List<Int>?>,
)

/** The regional hub stations, as columns: one entry per hub station. */
@Serializable
internal class ServiceHubs(val node: List<Int>, val rank: List<Int>)

/**
 * The file `services.json`: the routes on the regional network (see [NetworkFile] for the
 * conventions of both files).
 *
 * - [format] is always "streckenauslastung-services"; [version] is raised with every change that
 *   readers have to adapt to; [network] is the version of the network file it refers to.
 * - [source]: the number of candidate ways searched per hop and the measured saving per passed station.
 * - A path or coverage is a flat list of runs along lines: `line, from, to, line, from, to, …`, with
 *   `from` and `to` the positions of nodes on the line; `from > to` runs against the direction in which
 *   the line is listed.
 * - [routes]: the GTFS route ID, name (the short name after the fixes of `Preprocessing.kt`, with the suffix that tells
 *   the route apart from its variants), route type and agency name of each regional route, sorted by route type, short
 *   name, suffix, then ID. Its `coverage` is its regular coverage (see spec.md, "Timetable terms"): the
 *   line sections that the paths of its trips use on the same weekday in at least [REGULAR_WEEKS] weeks, as runs with
 *   `from < to`, sorted by line and position. A line with a gap has several runs. It is empty for a route without
 *   regularly used sections.
 * - [mainRouteSpans]: the main route spans of these routes (see spec.md, "Timetable terms"), without those that
 *   `listedSpans` in `Routes.kt` leaves out as duplicates, so a route can have none: the index of its
 *   route, its trip days, its typical stop sequence as nodes (null for a
 *   station that is no node) and its path (null if a hop is unconnectable).
 * - [hubs]: the regional hub stations (see pipeline/spec.md) that are nodes, in hub order, with their rank.
 */
@Serializable
internal class ServicesFile(
    val format: String,
    val version: Int,
    val network: NetworkReference,
    val source: ServicesSource,
    val routes: ServiceRoutes,
    val mainRouteSpans: ServiceRouteSpans,
    val hubs: ServiceHubs,
)

internal const val SERVICES_FORMAT = "streckenauslastung-services"
internal const val SERVICES_VERSION = 4

/** The services file of [services]; [nodeIds] are the nodes in the order of the network file. */
internal fun servicesFile(services: Services, nodeIds: List<String>, source: ServicesSource): ServicesFile {
    val index = nodeIds.withIndex().associate { (i, id) -> id to i }

    fun flat(runs: List<LineRun>) = runs.flatMap { listOf(it.line, it.from, it.to) }
    val routes = services.routes
    val spans = services.spans
    val hubs = services.hubs.filter { it.stationId in index }
    return ServicesFile(
        SERVICES_FORMAT,
        SERVICES_VERSION,
        NetworkReference(NETWORK_VERSION),
        source,
        ServiceRoutes(
            routes.map { it.id },
            routes.map { it.info.name },
            routes.map { it.info.type.code },
            routes.map { it.info.agency },
            routes.map { flat(it.coverage) },
        ),
        ServiceRouteSpans(
            spans.map { it.route },
            spans.map { it.tripDays },
            spans.map { span -> span.stations.map { index[it] } },
            spans.map { span -> span.path?.let(::flat) },
        ),
        ServiceHubs(hubs.map { index.getValue(it.stationId) }, hubs.map { it.rank }),
    )
}
