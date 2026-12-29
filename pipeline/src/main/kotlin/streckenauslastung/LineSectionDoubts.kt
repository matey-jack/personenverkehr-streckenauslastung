package streckenauslastung

import java.util.Locale

/** The report of the hops for which it is doubtful whether they are line sections. */
internal const val SECTION_DOUBTS_FILE = "line-section-doubts.csv"

/** The report of what looks odd in the network, but can't be decided by an input file. */
internal const val ODDITIES_FILE = "network-oddities.csv"

/** The report of doubtful paths, until the one for manual pathing replaces it. */
internal const val PATHING_WARNINGS_FILE = "network_warnings.csv"

/**
 * A row of the report [SECTION_DOUBTS_FILE]: the hop from [from] to [to], each with its ID and name, the manual [decision]
 * about it and the [reasons] why it is listed. What the data doesn't have is null.
 *
 * - [heuristicSection]: whether step 1 would make it a line section without the decision; null for an ignored hop, and
 *   if no trips are left for step 1.
 * - [times]: those of all trips with the hop, [mainRouteTimes] those of its main route [mainRoute], whose primary route
 *   span has the ends [mainRouteEnds]. [doubtful] are the times of the trips that cause the reasons, of the route
 *   [doubtfulRoute] in the first place.
 * - [filling]: the hop chains filling it, by their stations, with [mainFillingRoute] the main route of the first one.
 * - [otherWay]: the names of the stations of the best other way through the network, and its seconds.
 */
internal class SectionRow(
    val from: Pair<String, String>,
    val to: Pair<String, String>,
    val decision: LineSectionDecision?,
    val reasons: List<WarningKind>,
    val heuristicSection: Boolean?,
    val times: RouteTimes?,
    val mainRoute: String?,
    val mainRouteEnds: Pair<String, String>?,
    val doubtful: RouteTimes?,
    val doubtfulRoute: String?,
    val filling: List<Pair<List<String>, RouteTimes>>,
    val mainFillingRoute: String?,
    val otherWay: Pair<List<String>, Long>?,
)

/**
 * The rows of the report about line sections (see feature-ambiguous-line-section.md, "Output file"): the hops with a
 * doubt in step 1 or 2 or a manual decision. [input] and [allPatterns] include the trips left out by ignored hops.
 */
internal fun sectionRows(
    input: RegionalInput,
    allPatterns: List<StopPattern>,
    manual: Map<Hop, LineSectionDecision>,
    network: Network,
    services: Services,
    finder: PathFinder,
    limits: SavingLimits,
): List<SectionRow> {
    fun name(id: String) = input.stations[id]?.name

    fun routeName(id: String) = input.routes.getValue(id).shortName
    val stationNames = input.stations.mapValues { it.value.name }
    val withHop = patternsByHop(allPatterns)
    val tripsByRoute = input.trips.groupBy { it.routeId }
    val spanEnds = HashMap<String, Pair<String, String>>()

    /** The names of the two ends of the primary route span of the route. */
    fun endsOf(routeId: String) = spanEnds.getOrPut(routeId) {
        val route = gtfsRoute(routeId, input.routes.getValue(routeId), tripsByRoute.getValue(routeId), stationNames)
        route.mainSpans.first().let { it.firstStation to it.lastStation }
    }

    /** The hop chains to show, the one with the most trip days first. */
    fun filling(hop: Hop, heuristicSection: Boolean?): List<Pair<List<String>, RouteTimes>> {
        val chains = network.chains.filling(hop)
        val hopSecs = withHop[hop].orEmpty().map { it.hopTimes.getValue(hop).median() }
        val shown = if (heuristicSection != false) {
            chains
        } else {
            chains.filter { (stations, times) ->
                hopSecs.any { limits.compare(it, times.all.median(), stations.size - 2) != Fit.TOO_FAST }
            }
        }
        return shown.toList().sortedWith(
            compareByDescending<Pair<List<String>, RouteTimes>> { it.second.all.tripDays }
                .thenBy { it.first.joinToString(" ") },
        )
    }

    fun row(hop: Hop): SectionRow {
        val entry = manual[hop]
        val patterns = withHop[hop]
        val doubts = (network.doubts[hop].entries + services.doubts[hop].entries).associate { it.key to it.value }
        // Of an ignored hop, no trips are left, but the decision works.
        val inUse = if (entry?.decision == Decision.IGNORE) patterns != null else hop in network.hops
        val heuristicSection =
            if (hop in network.hops) hop in network.heuristicSections else null
        val agrees = entry != null && heuristicSection == (entry.decision == Decision.SECTION)
        val redundant = agrees && doubts.isEmpty() && hop !in services.movedDoubts
        val reasons = listOfNotNull(
            WarningKind.MANUAL.takeIf { entry != null },
            WarningKind.MANUAL_UNUSED.takeIf { !inUse },
            WarningKind.MANUAL_REDUNDANT.takeIf { redundant },
        ) + doubts.keys.sorted()
        val (from, to) = if (entry == null) hop.a to hop.b else entry.fromId to entry.toId
        val times = patterns?.let { routeTimes(hop, it) }
        val doubtful = doubts.values.flatten().distinct().ifEmpty { null }?.let { routeTimes(hop, it) }
        val chains = filling(hop, heuristicSection).map { (stations, chain) ->
            val names = stations.map { name(it) ?: it }
            (if (from == hop.a) names else names.reversed()) to chain
        }
        return SectionRow(
            from to (name(from) ?: entry?.fromName ?: from),
            to to (name(to) ?: entry?.toName ?: to),
            entry,
            reasons,
            heuristicSection,
            times,
            times?.mainRoute?.let(::routeName),
            times?.mainRoute?.let(::endsOf),
            doubtful,
            doubtful?.mainRoute?.let(::routeName),
            chains,
            chains.firstOrNull()?.second?.mainRoute?.let(::routeName),
            times?.let { finder.otherWay(from, to, it.all.median()) }
                ?.let { way -> way.stations.map { name(it) ?: it } to way.secs },
        )
    }
    return (network.doubts.hops + services.doubts.hops + manual.keys).map(::row).sortedWith(
        compareByDescending<SectionRow> { it.times?.all?.tripDays ?: 0 }
            .thenBy { it.from.second }.thenBy { it.to.second }.thenBy { it.from.first }.thenBy { it.to.first },
    )
}

/**
 * The report of the [rows]. Its columns are described in feature-ambiguous-line-section.md, "Output file". The first ones
 * are those of the input file (see [parseLineSectionDecisions]), so that rows can be copied there.
 */
internal fun sectionDoubtsCsv(rows: List<SectionRow>): String = buildString {
    fun minutes(times: TravelTimes?) = times?.let { minutes(it.median()) }
    appendLine(
        "from_id,from_name,to_id,to_name,decision,comment,reasons,heuristic_decision," +
            "num_routes,trip_days,median_mins,route_id,route,route_first_station,route_last_station," +
            "route_trip_days,route_median_mins,doubtful_trip_days,doubtful_median_mins,doubtful_route," +
            "filling_num_routes,filling_trip_days,filling_median_mins,filling_num_chains,filling_route,filling_chain," +
            "other_way,other_way_mins",
    )
    for (row in rows) {
        val times = row.times
        val ofMainRoute = times?.of(times.mainRoute)
        val filling = row.filling.takeIf { it.isNotEmpty() }
            ?.let { chains -> RouteTimes().also { sum -> for ((_, chain) in chains) sum.add(chain) } }
        val heuristic = row.heuristicSection?.let { if (it) Decision.SECTION else Decision.PATH }
        val fields = listOf(
            row.from.first,
            row.from.second,
            row.to.first,
            row.to.second,
            row.decision?.decision?.label,
            row.decision?.comment,
            row.reasons.joinToString(" ") { it.label },
            heuristic?.label,
            times?.numRoutes,
            times?.all?.tripDays,
            minutes(times?.all),
            times?.mainRoute,
            row.mainRoute,
            row.mainRouteEnds?.first,
            row.mainRouteEnds?.second,
            ofMainRoute?.tripDays,
            minutes(ofMainRoute),
            row.doubtful?.all?.tripDays,
            minutes(row.doubtful?.all),
            row.doubtfulRoute,
            filling?.numRoutes,
            filling?.all?.tripDays,
            minutes(filling?.all),
            filling?.let { row.filling.size },
            row.mainFillingRoute,
            row.filling.firstOrNull()?.first?.joinToString(" > "),
            row.otherWay?.first?.joinToString(" > "),
            row.otherWay?.second?.let(::minutes),
        )
        appendLine(fields.joinToString(",") { csvField(it?.toString().orEmpty()) })
    }
}

private fun minutes(secs: Long) = "%.1f".format(Locale.ROOT, secs / 60.0)
