package streckenauslastung

import kotlinx.serialization.Serializable
import java.time.LocalDate

/**
 * A route of a network with its regular [coverage]: the parts of lines, sorted, disjoint and with from < to.
 */
internal class NetworkRoute(val id: String, val info: RouteInfo, val coverage: List<LineRun>)

/**
 * A main route span of the route at index [route], with its [stations] (typical stop sequence) and [path] (null if
 * unconnectable).
 */
internal class NetworkRouteSpan(
    val route: Int,
    val tripDays: Long,
    val stations: List<String>,
    val path: List<LineRun>?,
)

/**
 * The routes on a network: the [routes] themselves, their main route [spans], the [hubs] among only these routes and all
 * [paths].
 */
internal class NetworkRoutes(
    val routes: List<NetworkRoute>,
    val spans: List<NetworkRouteSpan>,
    val hubs: List<Hub>,
    val paths: TripPaths,
) {
    val warnings get() = paths.oddities

    /** For each outcome, the number of distinct hops pathed with it. */
    val outcomes get() = paths.outcomes.mapValues { it.value.size }
}

/** The GTFS route [id] with the given [trips]. */
internal fun gtfsRoute(id: String, info: RouteInfo, trips: List<LoadedTrip>, stationNames: Map<String, String>): Route {
    val groups = trips.groupBy { it.stations }.map { (stations, same) ->
        val travelSecs = HashMap<Long, Long>()
        for (trip in same) travelSecs.merge(trip.times.secs(0, stations.lastIndex), trip.times.days, Long::plus)
        TripGroup(stations, same.sumOf { it.times.days }, tripsOn(same), travelSecs)
    }
    return Route(id, info.shortName, info.type, groups, stationNames, info.agency, info.suffix)
}

/**
 * Finds the paths of the trip [groups] and of the main route spans on the [network] (see NetworkDerivation.md, "Finding
 * the path of a trip"), the regular coverage of the routes and their hub stations. [decisions] are the manual
 * ones about paths.
 */
internal fun deriveRoutes(
    input: NetworkInput,
    groups: List<TimedTripGroup>,
    network: Network,
    finder: PathFinder,
    decisions: Map<HopOfRoute, PathingDecision> = emptyMap(),
): NetworkRoutes {
    val paths = TripPaths(input, groups, network, finder, PathingChoices(decisions, finder))

    // For each route, the number of its trips on each date over each section that it uses.
    val usage = HashMap<String, HashMap<LineRun, HashMap<LocalDate, Int>>>()
    for (group in groups) {
        val path = paths.ofGroup(group)
        val ofRoute = usage.getOrPut(group.routeId) { HashMap() }
        for (section in singleSections(path)) {
            val tripsOn = ofRoute.getOrPut(section) { HashMap() }
            for ((date, trips) in group.tripsOn) tripsOn.merge(date, trips, Int::plus)
        }
    }
    paths.finish()

    val stationNames = input.stations.mapValues { it.value.name }
    val tripsByRoute = input.trips.groupBy { it.routeId }
    val routeIds = tripsByRoute.keys.sortedWith(
        compareBy<String> { input.routes.getValue(it).type.code }
            .thenBy { input.routes.getValue(it).shortName }
            .thenBy { input.routes.getValue(it).suffix.length }
            .thenBy { input.routes.getValue(it).suffix }
            .thenBy { it },
    )
    val routes = ArrayList<NetworkRoute>()
    val gtfsRoutes = ArrayList<Route>()
    val spans = ArrayList<NetworkRouteSpan>()
    for (id in routeIds) {
        val info = input.routes.getValue(id)
        routes += NetworkRoute(id, info, regularCoverage(usage.getValue(id)))
        gtfsRoutes += gtfsRoute(id, info, tripsByRoute.getValue(id), stationNames)
    }
    val indexOf = routeIds.withIndex().associate { (index, id) -> id to index }
    for ((route, span) in listedSpans(gtfsRoutes)) {
        val (path, connected) = paths.ofSpan(route.id, span.stationIds)
        spans +=
            NetworkRouteSpan(indexOf.getValue(route.id), span.tripDays, span.stationIds, path.takeIf { connected })
    }
    val hubs = hubOverview(toListedSpans(gtfsRoutes), stationNames).hubs
    return NetworkRoutes(routes, spans, hubs, paths)
}

/** The line sections that [path] uses, each once and as a run with from < to. */
private fun singleSections(path: List<LineRun>): Set<LineRun> = path.flatMap { (line, from, to) ->
    (minOf(from, to) until maxOf(from, to)).map { LineRun(line, it, it + 1) }
}.toSet()

/**
 * The sections of [usage] with regular trips (see domain-model.md, "Timetable terms"), given the number of trips on each
 * date, with neighbouring sections joined.
 */
internal fun regularCoverage(usage: Map<LineRun, Map<LocalDate, Int>>): List<LineRun> =
    joinRuns(usage.filterValues { regularTrips(it) > 0 }.keys.sortedWith(compareBy({ it.line }, { it.from })))

/** The parameters the paths are found with. */
@Serializable
internal class RoutesSource(val pathCandidates: Int, val passSavingSecs: Long)

/** The version of the network file that a routes file refers to. */
@Serializable
internal class NetworkReference(val version: Int)

/** The routes, as columns: one entry per route. */
@Serializable
internal class RouteColumns(
    val id: List<String>,
    val name: List<String>,
    val type: List<Int>,
    val agency: List<String?>,
    val coverage: List<List<Int>>,
)

/** The main route spans, as columns: one entry per main route span. */
@Serializable
internal class RouteSpanColumns(
    val route: List<Int>,
    val tripDays: List<Long>,
    val stops: List<List<Int?>>,
    val path: List<List<Int>?>,
)

/** The hub stations, as columns: one entry per hub station. */
@Serializable
internal class HubColumns(val node: List<Int>, val rank: List<Int>)

/**
 * The file `routes.json`: the routes on the network of `network.json` (see [NetworkFile] for the
 * conventions of both files).
 *
 * - [format] is always "streckenauslastung-routes"; [version] is raised with every change that
 *   readers have to adapt to; [network] is the version of the network file it refers to.
 * - [source]: the number of candidate paths searched per hop and the measured saving per passed station.
 * - A path or coverage is a flat list of runs along lines: `line, from, to, line, from, to, …`, with
 *   `from` and `to` the positions of nodes on the line; `from > to` runs against the direction in which
 *   the line is listed.
 * - [routes]: the GTFS route ID, name (the short name after the fixes of `Preprocessing.kt`, with the suffix that tells
 *   the route apart from its variants), route type and agency name of each route, sorted by route type, short
 *   name, suffix, then ID. Its `coverage` is its regular coverage (see domain-model.md, "Timetable terms"): the
 *   line sections that the paths of its trips use on the same weekday in at least [REGULAR_WEEKS] weeks, as runs with
 *   `from < to`, sorted by line and position. A line with a gap has several runs. It is empty for a route without
 *   regularly used sections.
 * - [mainRouteSpans]: the main route spans of these routes (see domain-model.md, "Timetable terms"), without those that
 *   `listedSpans` in `Routes.kt` leaves out as duplicates, so a route can have none: the index of its
 *   route, its trip days, its typical stop sequence as nodes (null for a
 *   station that is no node) and its path (null if a hop is unconnectable).
 * - [hubs]: the hub stations among only these routes (see RoutesAndHubs.md, "Hub stations") that are nodes, in hub order, with their
 *   rank.
 */
@Serializable
internal class RoutesFile(
    val format: String,
    val version: Int,
    val network: NetworkReference,
    val source: RoutesSource,
    val routes: RouteColumns,
    val mainRouteSpans: RouteSpanColumns,
    val hubs: HubColumns,
)

internal const val ROUTES_FORMAT = "streckenauslastung-routes"
internal const val ROUTES_VERSION = 5

/** The routes file of [networkRoutes]; [nodeIds] are the nodes in the order of the network file. */
internal fun routesFile(networkRoutes: NetworkRoutes, nodeIds: List<String>, source: RoutesSource): RoutesFile {
    val index = nodeIds.withIndex().associate { (i, id) -> id to i }

    fun flat(runs: List<LineRun>) = runs.flatMap { listOf(it.line, it.from, it.to) }
    val routes = networkRoutes.routes
    val spans = networkRoutes.spans
    val hubs = networkRoutes.hubs.filter { it.stationId in index }
    return RoutesFile(
        ROUTES_FORMAT,
        ROUTES_VERSION,
        NetworkReference(NETWORK_VERSION),
        source,
        RouteColumns(
            routes.map { it.id },
            routes.map { it.info.name },
            routes.map { it.info.type.code },
            routes.map { it.info.agency },
            routes.map { flat(it.coverage) },
        ),
        RouteSpanColumns(
            spans.map { it.route },
            spans.map { it.tripDays },
            spans.map { span -> span.stations.map { index[it] } },
            spans.map { span -> span.path?.let(::flat) },
        ),
        HubColumns(hubs.map { index.getValue(it.stationId) }, hubs.map { it.rank }),
    )
}
