package streckenauslastung

import java.util.Locale

/** The report of the hops for which it is doubtful whether they are line sections. */
internal const val SECTION_DOUBTS_FILE = "line-section-doubts.csv"

/** The report of what looks odd in the network, but can't be decided by an input file. */
internal const val ODDITIES_FILE = "network-oddities.csv"

/**
 * A row of the report [SECTION_DOUBTS_FILE]: the hop from [from] to [to], each with its ID and name, the manual [decision]
 * about it and the [reasons] why it is listed. What the data doesn't have is null.
 *
 * - [heuristicSection]: whether the heuristic would make it a line section without the decision; null for an ignored
 *   hop, and if no trips with it are left.
 * - [times]: those of all trips with the hop, [mainRouteTimes] those of its main route [mainRoute], whose primary route
 *   span has the ends [mainRouteEnds]. [doubtful] are the times of the trips that cause the reasons, of the route
 *   [doubtfulRoute] in the first place.
 * - [filling]: the hop chains filling it, by their stations, with [mainFillingRoute] the main route of the first one.
 * - [otherPath]: the names of the stations of the best other path through the network, and its seconds.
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
    val otherPath: Pair<List<String>, Long>?,
)

/**
 * The rows of the report about line sections: the hops with a doubt from the network derivation or the trip pathing
 * (see NetworkDerivation.md, "Line section doubts"), or a manual decision. They are sorted by trip days, most first,
 * then by the names and IDs of their ends.
 *
 * [input] and [allGroups] include the trips left out by ignored hops.
 */
internal fun sectionRows(
    input: RegionalInput,
    allGroups: List<TimedTripGroup>,
    manual: Map<Hop, LineSectionDecision>,
    network: Network,
    networkRoutes: NetworkRoutes,
    finder: PathFinder,
    limits: SavingLimits,
): List<SectionRow> {
    fun name(id: String) = input.stations[id]?.name

    fun routeName(id: String) = input.routes.getValue(id).shortName
    val stationNames = input.stations.mapValues { it.value.name }
    val withHop = groupsByHop(allGroups)
    val tripsByRoute = input.trips.groupBy { it.routeId }
    val spanEnds = HashMap<String, Pair<String, String>>()

    /** The names of the two ends of the primary route span of the route. */
    fun endsOf(routeId: String) = spanEnds.getOrPut(routeId) {
        val route = gtfsRoute(routeId, input.routes.getValue(routeId), tripsByRoute.getValue(routeId), stationNames)
        route.mainSpans.first().let { it.firstStation to it.lastStation }
    }

    /** The hop chains to show, the one with the most trip days first. */
    fun filling(hop: Hop, heuristicSection: Boolean?): List<Pair<List<String>, RouteTimes>> {
        val chains = network.chains.filling(hop).mapValues { it.value.all }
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
        val groups = withHop[hop]
        val doubts = (network.doubts[hop].entries + networkRoutes.paths.sectionDoubts[hop].entries).associate {
            it.key to
                it.value
        }
        // Of an ignored hop, no trips are left, but the decision works.
        val inUse = if (entry?.decision == Decision.IGNORE) groups != null else hop in network.hops
        val heuristicSection =
            if (hop in network.hops) hop in network.heuristicSections else null
        val agrees = entry != null && heuristicSection == (entry.decision == Decision.SECTION)
        val redundant = agrees && doubts.isEmpty() && hop !in networkRoutes.paths.movedDoubts
        val reasons = listOfNotNull(
            WarningKind.MANUAL.takeIf { entry != null },
            WarningKind.MANUAL_UNUSED.takeIf { !inUse },
            WarningKind.MANUAL_REDUNDANT.takeIf { redundant },
        ) + doubts.keys.sorted()
        val (from, to) = if (entry == null) hop.a to hop.b else entry.fromId to entry.toId
        val times = groups?.let { routeTimes(hop, it) }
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
            times?.let { finder.otherPath(from, to, it.all.median()) }
                ?.let { path -> path.stations.map { name(it) ?: it } to path.secs },
        )
    }
    return (network.doubts.keys + networkRoutes.paths.sectionDoubts.keys + manual.keys).map(::row).sortedWith(
        compareByDescending<SectionRow> { it.times?.all?.tripDays ?: 0L }
            .thenBy { it.from.second }.thenBy { it.to.second }.thenBy { it.from.first }.thenBy { it.to.first },
    )
}

/**
 * The report of the [rows], one per hop. All travel times are medians in minutes. Minimum and maximum can be added if
 * the medians turn out not to be enough to decide.
 *
 * Output CSV columns:
 *  - `from_id` to `comment`: as in the input file (see [parseLineSectionDecisions]), so that rows can be copied there.
 *    `decision` and `comment` are empty without a row there, so an undecided row has to be filled in after copying;
 *  - `reasons`: why the hop is listed, as labels of [WarningKind], separated by spaces;
 *  - `heuristic_decision`: `section` or `no-section`, what the heuristic would decide without the row for this hop, but
 *    with all others. Empty for `ignore`, and if `ignore` rows leave out all trips with the hop, because the heuristic
 *    never sees them;
 *  - `num_routes`, `trip_days`, `median_mins`: the routes with this hop, their trip days and travel time;
 *  - `route_id`, `route`, `route_first_station`, `route_last_station`: the route with the most trip days on this hop,
 *    by its ID, its short name without suffix and the ends of its primary route span;
 *  - `route_trip_days`, `route_median_mins`: trip days and travel time of that route on this hop;
 *  - `doubtful_trip_days`, `doubtful_median_mins`, `doubtful_route`: trip days, travel time and main route (short name)
 *    of only the trips that cause the reasons, all reasons taken together. Empty if there are only manual reasons;
 *  - `filling_num_routes`, `filling_trip_days`, `filling_median_mins`: the routes with trips that have a hop chain
 *    filling the hop, their trip days and travel time;
 *  - `filling_num_chains`: the number of different hop chains filling the hop;
 *  - `filling_route`, `filling_chain`: the one of them with the most trip days, by the short name of its main route and
 *    its stations. It is listed even if some of its own hops are doubtful;
 *  - `other_path`, `other_path_mins`: the path through the network, other than the line section of the hop, that
 *    matches its travel time best, by its stations and the sum of the travel times of its line sections. It is the best
 *    match among the paths that the hop fits, or else among those that are possible, or else among all paths searched.
 *    It is needed for hops that no hop chain fills. All paths that come into question are only in
 *    [PATHING_DOUBTS_FILE].
 *
 * The numbers of the hop and its main route include the trips left out by `ignore`, so that these decisions can still
 * be checked. The filling columns don't, because the heuristic doesn't use the hop chains of these trips either. If
 * `heuristic_decision` is `no-section`, they also leave out the hop chains that all trip groups are too fast for.
 */
internal fun sectionDoubtsCsv(rows: List<SectionRow>): String = buildString {
    fun minutes(times: TravelTimes?) = times?.let { minutes(it.median()) }
    appendLine(
        "from_id,from_name,to_id,to_name,decision,comment,reasons,heuristic_decision," +
            "num_routes,trip_days,median_mins,route_id,route,route_first_station,route_last_station," +
            "route_trip_days,route_median_mins,doubtful_trip_days,doubtful_median_mins,doubtful_route," +
            "filling_num_routes,filling_trip_days,filling_median_mins,filling_num_chains,filling_route,filling_chain," +
            "other_path,other_path_mins",
    )
    for (row in rows) {
        val times = row.times
        val ofMainRoute = times?.of(times.mainRoute)
        val filling = row.filling.takeIf { it.isNotEmpty() }
            ?.let { chains -> RouteTimes().also { sum -> for ((_, chain) in chains) sum.add(chain) } }
        val heuristic = row.heuristicSection?.let { if (it) Decision.SECTION else Decision.NO_SECTION }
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
            row.otherPath?.first?.joinToString(" > "),
            row.otherPath?.second?.let(::minutes),
        )
        appendLine(fields.joinToString(",") { csvField(it?.toString().orEmpty()) })
    }
}

internal fun minutes(secs: Long) = "%.1f".format(Locale.ROOT, secs / 60.0)
