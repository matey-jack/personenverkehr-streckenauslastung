package streckenauslastung

/** The report of the hops for which it is doubtful which path the trips of a route take. */
internal const val PATHING_DOUBTS_FILE = "pathing-doubts.csv"

/**
 * A hop from [from] to [to] with a doubtful or decided path in the trips of [route], or of all routes that have no row
 * of their own if it is empty: the [reasons], the travel times of all its trips and of the [doubtful] ones.
 */
internal class PathingCase(
    val from: String,
    val to: String,
    val route: String,
    val decision: PathingDecision?,
    val reasons: List<WarningKind>,
    val times: TravelTimes?,
    val doubtful: TravelTimes?,
)

/**
 * A row of the report [PATHING_DOUBTS_FILE]: a [path] that comes into question for [case], from its `from` to its `to`.
 * It is null for a decision that no trip needs or that is impossible.
 *
 * [viaIds] are the fewest stations that give exactly this path, or those of the decision for the path decided; empty
 * for the line section of the hop, and null if no stations give this path. [decided] tells whether it is the path
 * decided, and [taken] has the travel times of the trips taking it. [fit] is null for the line section of the hop.
 */
internal class PathingRow(
    val case: PathingCase,
    val path: NetworkPath?,
    val viaIds: List<String>?,
    val decided: Boolean,
    val manual: Boolean,
    val taken: TravelTimes?,
    val fit: Fit?,
)

private fun timesOf(hop: Hop, groups: Collection<TimedTripGroup>): TravelTimes? =
    groups.ifEmpty { null }?.let { routeTimes(hop, it).all }

/**
 * The rows of the report about pathing (see NetworkDerivation.md, "Report on pathing"), given all [paths]. [input] and
 * [groups] are without the trips of ignored hops, which have no path.
 */
internal fun pathingRows(
    input: RegionalInput,
    groups: List<TimedTripGroup>,
    paths: TripPaths,
    finder: PathFinder,
): List<PathingRow> {
    val choices = paths.choices
    val stopping = HashMap<String, Long>()
    for (group in groups) {
        val days = group.trips.sumOf { it.days }
        for (station in group.stations.toSet()) stopping.merge(station, days, Long::plus)
    }

    /** The rows for [hop], in the trips of [route] or by the row [decision] of the input file. */
    fun rows(hop: Hop, route: String, decision: PathingDecision?): List<PathingRow> {
        val taken = paths.taken[hop].orEmpty().filter {
            val name = paths.routeName(it.group.routeId)
            if (decision == null) name == route else choices.row(hop, name) === decision
        }
        val routes = taken.map { paths.routeName(it.group.routeId) }.distinct()
        val doubts = routes.map { paths.pathingDoubts[HopOfRoute(hop, it)] }
        val doubtful = doubts.flatMap { it.values.flatten() }.toSet()
        val decidedPath = decision?.let(choices::path)
        val reasons = listOfNotNull(
            WarningKind.MANUAL.takeIf { decision != null },
            WarningKind.MANUAL_UNUSED.takeIf { decision != null && taken.isEmpty() },
            WarningKind.MANUAL_IMPOSSIBLE.takeIf { decision != null && taken.isNotEmpty() && decidedPath == null },
            WarningKind.MANUAL_REDUNDANT
                .takeIf { decidedPath != null && taken.isNotEmpty() && paths.isRedundant(decision) },
        ) + doubts.flatMap { it.keys }.distinct().sorted()
        val (from, to) = if (decision == null) hop.a to hop.b else decision.fromId to decision.toId
        val times = timesOf(hop, taken.map { it.group })
        val doubtfulTimes = timesOf(hop, doubtful)
        val case = PathingCase(from, to, route, decision, reasons, times, doubtfulTimes)

        val shown = LinkedHashMap<List<String>, NetworkPath>()
        fun show(path: NetworkPath?) = path?.let { shown.putIfAbsent(it.stations, it) }
        for (one in taken) {
            show(one.path)
            if (one.manual ||
                one.group in doubtful
            ) {
                (listOf(one.heuristic.path) + one.heuristic.candidates).forEach(::show)
            }
        }
        val found = shown.values.map { path ->
            val takers = taken.filter { it.path?.stations == path.stations }
            val takenTimes = timesOf(hop, takers.map { it.group })
            val decided = path.stations == decidedPath?.stations
            val turned = if (from == hop.a) path else path.reversed()
            PathingRow(
                case,
                turned,
                if (decided) decision.viaIds else finder.viaFor(turned) { stopping[it] ?: 0 },
                decided,
                takers.any { it.manual },
                takenTimes,
                (takenTimes ?: doubtfulTimes ?: times)?.takeIf {
                    path.passed > 0
                }?.let { finder.compare(path, it.median()) },
            )
        }.sortedWith(
            compareByDescending<PathingRow> { it.taken?.tripDays ?: 0L }
                .thenBy { row -> times?.let { finder.mismatch(row.path!!, it.median()) } }
                .thenBy { it.path!!.stations.joinToString(" ") },
        )
        // A decision that gives no path is still listed, after the paths that the trips take instead.
        val without = PathingRow(case, null, decision?.viaIds, decided = true, manual = false, taken = null, fit = null)
        return if (decision != null && found.none { it.decided }) found + without else found
    }

    fun name(id: String) = input.stations[id]?.name ?: id
    val open = paths.pathingDoubts.keys.filter { (hop, route) -> choices.row(hop, route) == null }
    val byCase = open.map { (hop, route) -> hop to rows(hop, route, null) } +
        choices.decisions.values.map { it.key.hop to rows(it.key.hop, it.route, it) }
    val byHop = byCase.filter { it.second.isNotEmpty() }.groupBy({ it.first }, { it.second })
    return byHop.toList().sortedWith(
        compareByDescending<Pair<Hop, *>> { (hop, _) -> paths.network.hops[hop]?.tripDays ?: 0L }
            .thenBy { name(it.first.a) }.thenBy { name(it.first.b) }.thenBy { it.first.a }.thenBy { it.first.b },
    ).flatMap { (_, cases) ->
        cases.sortedWith(
            compareByDescending<List<PathingRow>> { it.first().case.times?.tripDays ?: 0L }
                .thenBy { it.first().case.route },
        ).flatten()
    }
}

/**
 * The report of the [rows]. Its columns are described in NetworkDerivation.md, "Report on pathing". The first ones are
 * those of the input file (see [parsePathingDecisions]), so that rows can be copied there.
 */
internal fun pathingDoubtsCsv(rows: List<PathingRow>, name: (String) -> String): String = buildString {
    appendLine(
        "from_id,from_name,to_id,to_name,route,via_ids,via_names,comment,reasons,chosen_by," +
            "trip_days,median_mins,doubtful_trip_days,doubtful_median_mins,taken_trip_days,taken_median_mins," +
            "fit,path_mins,num_passed,path",
    )
    fun minutes(times: TravelTimes?) = times?.let { minutes(it.median()) }
    for (row in rows) {
        val case = row.case
        val decision = case.decision
        // An ID that is not in the data has only the name given in the input file.
        val fromName = name(case.from).takeIf { it != case.from } ?: decision?.fromName ?: case.from
        val toName = name(case.to).takeIf { it != case.to } ?: decision?.toName ?: case.to
        val viaNames = if (row.decided) {
            decision?.viaNames
        } else {
            row.viaIds?.joinToString(
                PATH_SEPARATOR,
                transform = name,
            )
        }
        val chosenBy = if (row.manual) "manual" else "heuristic"
        val fields = listOf(
            case.from,
            fromName,
            case.to,
            toName,
            case.route,
            row.viaIds?.joinToString(" ")?.ifEmpty { DIRECT },
            viaNames,
            decision?.comment.takeIf { row.decided },
            case.reasons.joinToString(" ") { it.label },
            chosenBy.takeIf { row.taken != null },
            case.times?.tripDays,
            minutes(case.times),
            case.doubtful?.tripDays,
            minutes(case.doubtful),
            row.taken?.tripDays,
            minutes(row.taken),
            row.fit?.name?.lowercase()?.replace('_', '-'),
            row.path?.let { minutes(it.secs) },
            row.path?.passed,
            row.path?.stations?.joinToString(PATH_SEPARATOR, transform = name),
        )
        appendLine(fields.joinToString(",") { csvField(it?.toString().orEmpty()) })
    }
}
