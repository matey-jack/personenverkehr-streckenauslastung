package streckenauslastung

/**
 * A main route span of the route [routeId] as listed on the hub stations page, which simply calls it a "route".
 * [name] is that of the route, with its suffix. [stationIds] is its typical stop sequence, in the direction given by [hubOverview].
 * [intermediateStops] and [travelSecs] are those of the route span. If it is not [isRegular], it is only listed
 * because its route has no regular route span.
 */
internal data class ListedSpan(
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

    /** The stations where the route span stops without starting or ending there. */
    val stops = stationIds.toSet() - ends
}

/** Stations with a rank of their own (see pipeline/spec.md), by station ID. This one is Berlin Hauptbahnhof. */
private val assignedRanks = mapOf("de:11000:900003201" to 20)

/** A hub station with the main route spans [ending] and [stopping] there (see pipeline/spec.md for the terms). */
internal class Hub(val stationId: String, val rank: Int, val ending: List<ListedSpan>, val stopping: List<ListedSpan>)

/** The [hubs] in their order and the [isolated] main route spans, all in their direction as listed. */
internal class HubOverview(val hubs: List<Hub>, val isolated: List<ListedSpan>)

/**
 * Groups the main route [spans] by hub station (see pipeline/spec.md, "Ideas on meaningfully grouping the Routes (via
 * their main route spans)").
 */
internal fun hubOverview(spans: List<ListedSpan>, stationNames: Map<String, String>): HubOverview {
    fun byStation(spans: List<ListedSpan>, stations: (ListedSpan) -> Set<String>) =
        HashMap<String, MutableList<ListedSpan>>().also { map ->
            for (span in spans) for (station in stations(span)) map.getOrPut(station) { ArrayList() }.add(span)
        }

    fun List<ListedSpan>.ofSeveralRoutes() = distinctBy { it.routeId }.size > 1

    val ending = byStation(spans) { it.ends }
    val stopping = byStation(spans) { it.stops }
    val calling = byStation(spans) { it.stationIds.toSet() }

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
    val connected = HashSet<ListedSpan>()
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
    val directed = spans.map { span ->
        val backwards = position(span.stationIds.last()) < position(span.stationIds.first())
        if (backwards) span.copy(stationIds = span.stationIds.reversed()) else span
    }
    val directedEnding = byStation(directed) { it.ends }
    val directedStopping = byStation(directed) { it.stops }
    val hubs = hubIds.map { Hub(it, rank(it), directedEnding[it].orEmpty(), directedStopping[it].orEmpty()) }
    return HubOverview(hubs, directed.filter { span -> span.stationIds.none { it in positions } })
}

/** The [listedSpans] of [routes] as they are listed on the page. */
internal fun toListedSpans(routes: List<Route>): List<ListedSpan> = listedSpans(routes).map { (route, span) ->
    ListedSpan(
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
