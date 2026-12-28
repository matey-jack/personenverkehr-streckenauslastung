package streckenauslastung

/**
 * A main route span of the route [routeId] as listed on the page, where it is simply called a "route".
 * [name] is that of the route, with its suffix. [stationIds] is its typical stop sequence, in the direction given by [hubOverview].
 * [intermediateStops] and [travelSecs] are those of the route span. If it is not [isRegular], it is only listed
 * because its route has no regular route span.
 */
internal data class ListedRoute(
    val routeId: String,
    val name: String,
    val type: RouteType,
    val stationIds: List<String>,
    val intermediateStops: Distribution = Distribution(emptyMap()),
    val travelSecs: Distribution = Distribution(emptyMap()),
    val isRegular: Boolean = true,
    val agency: String? = null,
) {
    val ends = setOf(stationIds.first(), stationIds.last())

    /** The stations where the route stops without starting or ending there. */
    val stops = stationIds.toSet() - ends
}

/** Stations with a rank of their own (see pipeline/spec.md), by station ID. This one is Berlin Hauptbahnhof. */
private val assignedRanks = mapOf("de:11000:900003201" to 20)

/** A hub station with the main route spans [ending] and [stopping] there (see pipeline/spec.md for the terms). */
internal class Hub(
    val stationId: String,
    val rank: Int,
    val ending: List<ListedRoute>,
    val stopping: List<ListedRoute>,
)

/** The [hubs] in their order and the [isolated] main route spans, all in their direction as listed. */
internal class HubOverview(val hubs: List<Hub>, val isolated: List<ListedRoute>)

/**
 * Groups [routes] by hub station (see pipeline/spec.md, "Ideas on meaningfully grouping the Routes (via their main
 * route spans)").
 */
internal fun hubOverview(routes: List<ListedRoute>, stationNames: Map<String, String>): HubOverview {
    fun byStation(routes: List<ListedRoute>, stations: (ListedRoute) -> Set<String>) =
        HashMap<String, MutableList<ListedRoute>>().also { map ->
            for (route in routes) for (station in stations(route)) map.getOrPut(station) { ArrayList() }.add(route)
        }

    fun List<ListedRoute>.ofSeveralRoutes() = distinctBy { it.routeId }.size > 1

    val ending = byStation(routes) { it.ends }
    val stopping = byStation(routes) { it.stops }
    val calling = byStation(routes) { it.stationIds.toSet() }

    fun rank(station: String) = assignedRanks[station] ?: ending[station].orEmpty().size
    val bySize = calling.keys.sortedWith(
        compareBy(
            { -rank(it) },
            { -stopping[it].orEmpty().size },
            { stationNames.getValue(it) },
            { it },
        ),
    )
    val hubIds = ArrayList<String>()
    val connected = HashSet<ListedRoute>()
    // All stations of one rank are decided together, before any of their routes count as
    // connected, so that stations of similar size are treated alike: if a dangling route runs
    // from A to B, where another route stops but no other route ends, both A and B become hubs.
    // Deciding station by station would make only the first of them a hub.
    for (stationsOfRank in bySize.groupBy(::rank).values) {
        val hubsOfRank = stationsOfRank.filter { station ->
            val callingHere = calling.getValue(station)
            val linksDangling = callingHere.ofSeveralRoutes() && callingHere.any { it !in connected }
            ending[station].orEmpty().ofSeveralRoutes() || linksDangling
        }
        hubIds += hubsOfRank
        for (hub in hubsOfRank) connected += calling.getValue(hub)
    }
    val positions = hubIds.withIndex().associate { (i, id) -> id to i }

    fun position(stationId: String) = positions[stationId] ?: hubIds.size
    val directed = routes.map { route ->
        val backwards = position(route.stationIds.last()) < position(route.stationIds.first())
        if (backwards) route.copy(stationIds = route.stationIds.reversed()) else route
    }
    val directedEnding = byStation(directed) { it.ends }
    val directedStopping = byStation(directed) { it.stops }
    val hubs = hubIds.map { Hub(it, rank(it), directedEnding[it].orEmpty(), directedStopping[it].orEmpty()) }
    return HubOverview(hubs, directed.filter { route -> route.stationIds.none { it in positions } })
}

/** The [listedSpans] of [routes] as they are listed on the page. */
internal fun listedRoutes(routes: List<Route>): List<ListedRoute> = listedSpans(routes).map { (route, span) ->
    ListedRoute(
        route.id,
        route.name,
        route.type,
        span.stationIds,
        span.intermediateStops,
        span.travelSecs,
        span.isRegular,
        route.agency,
    )
}
