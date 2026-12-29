package streckenauslastung

import java.time.LocalDate
import java.util.EnumMap

/** A path is taken for a detour if it is more than this many times as long as the distance between its ends… */
private const val DETOUR_FACTOR = 2

/** …and these are at least this far apart. Both distances are as the crow flies. */
private const val MIN_DETOUR_KM = 3

/**
 * Trips over a line section that fit another path as well are in doubt only if they are more than this many seconds
 * slower than the others (see NetworkDerivation.md, "Why trips are always pathed onto the line section of their hop by
 * default").
 */
private const val CLEARLY_SLOWER_SECS = 180L

/** Whether [path] is much longer than the distance between its ends as the crow flies. */
private fun isDetour(path: NetworkPath, stations: Map<String, StationInfo>): Boolean {
    val direct = tripKm(listOf(path.stations.first(), path.stations.last()), stations)
    return direct >= MIN_DETOUR_KM && tripKm(path.stations, stations) > DETOUR_FACTOR * direct
}

/**
 * The path of a hop in the trips of [group], from [Hop.a] to [Hop.b]: the [path] taken (null if unconnectable), whether
 * by a [manual] decision, and what the [heuristic] finds.
 */
internal class TakenPath(
    val group: TimedTripGroup,
    val path: NetworkPath?,
    val manual: Boolean,
    val heuristic: HopPathing,
)

/** A hop of a path with the [path] taken, whether by a [manual] decision, and the [candidates] of the heuristic. */
private class PathedHop(val hop: Hop, val path: NetworkPath?, val manual: Boolean, val candidates: List<NetworkPath>)

/**
 * Finds the paths of the trip [groups] and of the main route spans on the [network] (see NetworkDerivation.md, "Finding
 * the path of a trip") by the manual [choices] and by the heuristic of [finder], and collects what is doubtful about
 * them (see NetworkDerivation.md, "Warnings"). The doubts about paths are not collected for the hops of trip groups
 * that the 10-date rule leaves out, as they often have no path, but only for main route spans with them.
 */
internal class TripPaths(
    private val input: RegionalInput,
    private val groups: List<TimedTripGroup>,
    val network: Network,
    private val finder: PathFinder,
    val choices: PathingChoices,
) {
    /** The distinct hops pathed with each outcome. */
    val outcomes = EnumMap<PathOutcome, MutableSet<Hop>>(PathOutcome::class.java)

    /** The doubts about line sections. */
    val sectionDoubts = Doubts<Hop>()

    /** The doubts about paths. */
    val pathingDoubts = Doubts<HopOfRoute>()

    /** The hops with doubts that are about their paths only because it is decided that they are no line sections. */
    val movedDoubts = HashSet<Hop>()

    /** For each hop, the paths that the trip groups take. */
    val taken = LinkedHashMap<Hop, MutableList<TakenPath>>()

    private val warnings = LinkedHashMap<Pair<WarningKind, List<String>>, NetworkWarning>()
    val oddities get() = warnings.values.toList()

    private val ofTripGroups = HashSet<Pair<WarningKind, Hop>>()
    private val groupsOfRoute by lazy { groups.groupBy { it.routeId } }
    private val withHop by lazy { groupsByHop(groups) }
    private val references = HashMap<Pair<Hop, LocalDate?>, Long>()

    /** The short name of the route [id]. */
    fun routeName(id: String) = input.routes.getValue(id).shortName

    /**
     * What slow trips over the line section [hop] are compared with: the median of the trips that fit no other path, or
     * without such trips that of the line section. With a [week], only the trips in that week count.
     */
    private fun reference(hop: Hop, week: LocalDate?) = references.getOrPut(hop to week) {
        val clear = TravelTimes()
        for (group in withHop.getValue(hop).filter { week == null || it.week == week }) {
            val times = group.hopTimes.getValue(hop)
            val found = finder.forWeek(group.week).pathing(hop.a, hop.b, times.median())
            if (found.outcome == PathOutcome.SECTION) clear.add(times)
        }
        if (clear.tripDays > 0) clear.median() else network.sectionSecs(hop, week)
    }

    /**
     * Collects a doubt about [hop] for the trip group [group] or, if it is null, for a main route span of [routeId]. A
     * route span has the same trips again, so it counts only if the trip groups can't have this doubt.
     */
    private fun doubt(kind: WarningKind, hop: Hop, routeId: String, group: TimedTripGroup?) {
        fun concerned() = group?.let(::listOf) ?: groupsOfRoute.getValue(routeId).filter { hop in it.hopTimes }
        val moved = kind.move && network.decisions[hop] == Decision.NO_SECTION
        if (kind.topic == Topic.LINE_SECTION && !moved) {
            if (group != null) ofTripGroups += kind to hop
            if (group != null || kind to hop !in ofTripGroups) sectionDoubts.add(hop, kind, concerned())
        } else {
            if (moved) movedDoubts += hop
            if (group == null && hop !in network.leftOut) return
            pathingDoubts.add(HopOfRoute(hop, routeName(routeId)), kind, concerned())
        }
    }

    /**
     * Warns about each line section that a path along the hops [pathed] uses twice (see NetworkDerivation.md,
     * "Warnings"). The hops concerned are those with a longer path that uses it; if there are none, the trip stops at
     * both of its ends.
     */
    private fun warnReversals(
        pathed: List<PathedHop>,
        stations: List<String>,
        routeId: String,
        group: TimedTripGroup?,
    ) {
        fun NetworkPath.sections() = finder.sections(runs)
        val twice = pathed.flatMap { it.path?.sections().orEmpty() }.groupingBy { it }.eachCount()
            .filterValues { it > 1 }.keys
        for (section in twice) {
            val concerned = pathed.filter { it.path != null && it.path.passed > 0 && section in it.path.sections() }
            if (concerned.isEmpty()) {
                val key = WarningKind.REPEATED_SECTION to listOf(section.a, section.b)
                val times = stations.zipWithNext { a, b -> network.hops.getValue(hop(a, b)) }
                warnings.putIfAbsent(key, NetworkWarning(key.first, key.second, listOf(Involved(stations, times))))
                continue
            }
            val open = concerned.filter { !it.manual }
            val avoidable = open.filter { one -> one.candidates.any { section !in it.sections() } }
            val kind = if (avoidable.isEmpty()) WarningKind.FORCED_REVERSAL else WarningKind.AVOIDABLE_REVERSAL
            for (hop in avoidable.ifEmpty { open }.map { it.hop }.distinct()) doubt(kind, hop, routeId, group)
        }
    }

    /**
     * The reason for doubt that lies in how the heuristic [found] the path of [hop] for trips taking [hopSecs], in [week]
     * if it isn't null.
     */
    private fun doubtByTime(found: HopPathing, hop: Hop, hopSecs: Long, week: LocalDate?) = when (found.outcome) {
        PathOutcome.AMBIGUOUS -> WarningKind.AMBIGUOUS_PATHING

        PathOutcome.AMBIGUOUS_SECTION ->
            WarningKind.AMBIGUOUS_PATHING.takeIf { hopSecs > reference(hop, week) + CLEARLY_SLOWER_SECS }

        PathOutcome.TOO_SLOW -> WarningKind.NO_SLOW_PATH

        PathOutcome.TOO_FAST -> WarningKind.NO_FAST_PATH

        PathOutcome.NO_MATCH -> WarningKind.NO_MATCHING_PATH

        PathOutcome.UNCONNECTABLE -> WarningKind.UNCONNECTABLE

        PathOutcome.SECTION, PathOutcome.MATCHED, PathOutcome.MANUAL -> null
    }

    /**
     * The path along [stations], and whether all of its hops are connected; [timesOf] gives the travel times of a hop. It
     * is that of the trip group [group] or, if it is null, that of a main route span of [routeId].
     */
    private fun path(
        stations: List<String>,
        routeId: String,
        group: TimedTripGroup?,
        timesOf: (Hop) -> TravelTimes,
    ): Pair<List<LineRun>, Boolean> {
        val ofWeek = finder.forWeek(group?.week)
        val unwarned = if (group == null) emptySet() else network.leftOut
        val pathed = ArrayList<PathedHop>()
        val runs = ArrayList<LineRun>()
        for ((x, y) in stations.zipWithNext()) {
            val hop = hop(x, y)
            val hopSecs = timesOf(hop).median()
            val found = ofWeek.pathing(hop.a, hop.b, hopSecs)
            val decision = choices.choice(hop, routeName(routeId))
            val path = if (decision == null) found.path else choices.path(decision)
            outcomes.getOrPut(if (decision == null) found.outcome else PathOutcome.MANUAL) { HashSet() } += hop
            pathed += PathedHop(hop, path, decision != null, found.candidates)
            if (group != null) {
                taken.getOrPut(hop) { ArrayList() } += TakenPath(group, path, decision != null, found)
            }
            if (decision != null) {
                val tooFast = path!!.passed > 0 && ofWeek.compare(ofWeek.timed(path), hopSecs) == Fit.TOO_FAST
                if (tooFast && group != null) {
                    pathingDoubts.add(
                        HopOfRoute(hop, routeName(routeId)),
                        WarningKind.MANUAL_TOO_FAST,
                        listOf(group),
                    )
                }
            } else if (hop !in unwarned) {
                doubtByTime(found, hop, hopSecs, group?.week)?.let { doubt(it, hop, routeId, group) }
                if (path != null && isDetour(path, input.stations)) doubt(WarningKind.DETOUR, hop, routeId, group)
            }
            if (path != null) runs += if (x == hop.a) path.runs else path.reversed().runs
        }
        if (pathed.none { it.hop in unwarned }) warnReversals(pathed, stations, routeId, group)
        return joinRuns(runs) to pathed.all { it.path != null }
    }

    /** The path of the trips of [group], without the hops that nothing connects. */
    fun ofGroup(group: TimedTripGroup): List<LineRun> =
        path(group.stations, group.routeId, group, group.hopTimes::getValue).first

    /** The path of a main route span of [routeId] stopping at [stations], and whether all of its hops are connected. */
    fun ofSpan(routeId: String, stations: List<String>): Pair<List<LineRun>, Boolean> =
        path(stations, routeId, null) { hop -> timesOfRoute(routeId, hop) }

    private fun timesOfRoute(routeId: String, hop: Hop) =
        routeTimes(hop, groupsOfRoute.getValue(routeId).filter { hop in it.hopTimes }).all

    /** Collects the doubts that depend on the paths of all trip groups; to be called once these are found. */
    fun finish() {
        for ((hop, paths) in taken) {
            if (hop in network.leftOut) continue
            for ((route, ofRoute) in paths.filter { !it.manual }.groupBy { routeName(it.group.routeId) }) {
                val byPath = ofRoute.groupBy { it.path?.stations }
                if (byPath.size < 2) continue
                // The doubt is about the trips that take another path than most.
                val main = byPath.maxBy { (_, same) -> same.sumOf { it.group.hopTimes.getValue(hop).tripDays } }.key
                val others = ofRoute.filter { it.path?.stations != main }.map { it.group }
                pathingDoubts.add(HopOfRoute(hop, route), WarningKind.MIXED_PATHS, others)
            }
        }
        for (hop in network.elementary) {
            if (hop !in network.sections) continue
            // Only a fast train is evidence of another line: a slow one may be waiting.
            val proven = withHop.getValue(hop).any {
                finder.forWeek(it.week).isFastForOthers(hop.a, hop.b, it.hopTimes.getValue(hop).median())
            }
            if (!proven) sectionDoubts.add(hop, WarningKind.UNPROVEN_SECTION, withHop.getValue(hop))
        }
        val used = taken.values.flatten().mapNotNull {
            it.path
        }.distinct().flatMapTo(HashSet()) { finder.sections(it.runs) }
        for (hop in network.sections.keys - used) {
            sectionDoubts.add(hop, WarningKind.UNUSED_SECTION, withHop.getValue(hop))
        }
    }

    /** The trip groups with the hop of [decision] for which it is the row to look at. */
    fun concerned(decision: PathingDecision): List<TimedTripGroup> = withHop[decision.key.hop].orEmpty()
        .filter { choices.row(decision.key.hop, routeName(it.routeId)) === decision }

    /** Whether the possible [decision] could be removed without changing a path or hiding a doubt. */
    fun isRedundant(decision: PathingDecision): Boolean {
        val hop = decision.key.hop
        val trial = TripPaths(input, groups, network, finder, choices.without(decision))
        val path = choices.path(decision)!!.stations
        val concerned = concerned(decision)
        for (group in concerned) trial.ofGroup(group)
        val routes = concerned.map { it.routeId }.distinct()
        val sameForSpans = routes.all { id ->
            val other = trial.choices.choice(hop, routeName(id))
            val found =
                other?.let(trial.choices::path) ?: finder.pathing(hop.a, hop.b, timesOfRoute(id, hop).median()).path
            found?.stations == path
        }
        // The row for all routes silences the same doubts.
        val open = routes.map(::routeName).filter { trial.choices.choice(hop, it) == null }
        val doubted = open.isNotEmpty() &&
            (
                trial.sectionDoubts[hop].isNotEmpty() || open.any {
                    trial.pathingDoubts[HopOfRoute(hop, it)].isNotEmpty()
                }
                )
        return sameForSpans && !doubted && trial.taken.getValue(hop).all { it.path?.stations == path }
    }
}
