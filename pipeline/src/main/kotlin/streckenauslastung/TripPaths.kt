package streckenauslastung

import java.util.EnumMap

/** A way is taken for a detour if it is more than this many times as long as the distance between its ends… */
private const val DETOUR_FACTOR = 2

/** …and these are at least this far apart. Both distances are as the crow flies. */
private const val MIN_DETOUR_KM = 3

/**
 * Trips over a line section that fit another way as well are in doubt only if they are more than this many seconds slower
 * than the others (see feature-manual-pathing.md, "Why trips take the line section of their hop").
 */
private const val CLEARLY_SLOWER_SECS = 180L

/** Whether [way] is much longer than the distance between its ends as the crow flies. */
private fun isDetour(way: Way, stations: Map<String, StationInfo>): Boolean {
    val direct = tripKm(listOf(way.stations.first(), way.stations.last()), stations)
    return direct >= MIN_DETOUR_KM && tripKm(way.stations, stations) > DETOUR_FACTOR * direct
}

/**
 * The path of a hop in the trips of [pattern], from [Hop.a] to [Hop.b]: the [way] taken (null if unconnectable), whether by
 * a [manual] decision, and what the [heuristic] finds.
 */
internal class TakenWay(val pattern: StopPattern, val way: Way?, val manual: Boolean, val heuristic: HopPath)

/** A hop of a path with the [way] taken, whether by a [manual] decision, and the [candidates] of the heuristic. */
private class PathedHop(val hop: Hop, val way: Way?, val manual: Boolean, val candidates: List<Way>)

/**
 * Finds the paths of the stop [patterns] and of the main route spans on the [network] (see pipeline/spec.md, "Finding the
 * path of a trip") by the manual [choices] and by the heuristic of [finder], and collects what is doubtful about them (see
 * network-warnings.md). The reasons of step 2 are not collected for the hops of stop patterns that the 10-date rule leaves
 * out, as they often have no path, but only for main route spans with them.
 */
internal class TripPaths(
    private val input: RegionalInput,
    private val patterns: List<StopPattern>,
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

    /** For each hop, the ways that the stop patterns take. */
    val taken = LinkedHashMap<Hop, MutableList<TakenWay>>()

    private val warnings = LinkedHashMap<Pair<WarningKind, List<String>>, NetworkWarning>()
    val oddities get() = warnings.values.toList()

    private val ofStopPatterns = HashSet<Pair<WarningKind, Hop>>()
    private val patternsOfRoute by lazy { patterns.groupBy { it.routeId } }
    private val withHop by lazy { patternsByHop(patterns) }
    private val references = HashMap<Hop, Long>()

    /** The short name of the route [id]. */
    fun routeName(id: String) = input.routes.getValue(id).shortName

    /**
     * What slow trips over the line section [hop] are compared with: the median of the trips that fit no other way, or
     * without such trips that of the line section.
     */
    private fun reference(hop: Hop) = references.getOrPut(hop) {
        val clear = TravelTimes()
        for (pattern in withHop.getValue(hop)) {
            val times = pattern.hopTimes.getValue(hop)
            if (finder.path(hop.a, hop.b, times.median()).outcome == PathOutcome.SECTION) clear.add(times)
        }
        if (clear.tripDays > 0) clear.median() else network.sections.getValue(hop).median()
    }

    /**
     * Collects a doubt about [hop] for the stop pattern [pattern] or, if it is null, for a main route span of [routeId]. A
     * route span has the same trips again, so it counts only if the stop patterns can't have this doubt.
     */
    private fun doubt(kind: WarningKind, hop: Hop, routeId: String, pattern: StopPattern?) {
        fun concerned() = pattern?.let(::listOf) ?: patternsOfRoute.getValue(routeId).filter { hop in it.hopTimes }
        val moved = kind.move && network.decisions[hop] == Decision.PATH
        if (kind.topic == Topic.LINE_SECTION && !moved) {
            if (pattern != null) ofStopPatterns += kind to hop
            if (pattern != null || kind to hop !in ofStopPatterns) sectionDoubts.add(hop, kind, concerned())
        } else {
            if (moved) movedDoubts += hop
            if (pattern == null && hop !in network.leftOut) return
            pathingDoubts.add(HopOfRoute(hop, routeName(routeId)), kind, concerned())
        }
    }

    /**
     * Warns about each line section that a path along the hops [pathed] uses twice (see network-warnings.md). The hops
     * concerned are those with a longer way that uses it; if there are none, the trip stops at both of its ends.
     */
    private fun warnReversals(pathed: List<PathedHop>, stations: List<String>, routeId: String, pattern: StopPattern?) {
        fun Way.sections() = finder.sections(runs)
        val twice = pathed.flatMap { it.way?.sections().orEmpty() }.groupingBy { it }.eachCount()
            .filterValues { it > 1 }.keys
        for (section in twice) {
            val concerned = pathed.filter { it.way != null && it.way.passed > 0 && section in it.way.sections() }
            if (concerned.isEmpty()) {
                val key = WarningKind.REPEATED_SECTION to listOf(section.a, section.b)
                val times = stations.zipWithNext { a, b -> network.hops.getValue(hop(a, b)) }
                warnings.putIfAbsent(key, NetworkWarning(key.first, key.second, listOf(Involved(stations, times))))
                continue
            }
            val open = concerned.filter { !it.manual }
            val avoidable = open.filter { one -> one.candidates.any { section !in it.sections() } }
            val kind = if (avoidable.isEmpty()) WarningKind.FORCED_REVERSAL else WarningKind.AVOIDABLE_REVERSAL
            for (hop in avoidable.ifEmpty { open }.map { it.hop }.distinct()) doubt(kind, hop, routeId, pattern)
        }
    }

    /** The reason for doubt that lies in how the heuristic [found] the way of [hop] for trips taking [hopSecs]. */
    private fun doubtByTime(found: HopPath, hop: Hop, hopSecs: Long): WarningKind? = when (found.outcome) {
        PathOutcome.AMBIGUOUS -> WarningKind.AMBIGUOUS_PATHING

        PathOutcome.AMBIGUOUS_SECTION ->
            WarningKind.AMBIGUOUS_PATHING.takeIf { hopSecs > reference(hop) + CLEARLY_SLOWER_SECS }

        PathOutcome.TOO_SLOW -> WarningKind.NO_SLOW_WAY

        PathOutcome.TOO_FAST -> WarningKind.NO_FAST_WAY

        PathOutcome.NO_MATCH -> WarningKind.NO_MATCHING_WAY

        PathOutcome.UNCONNECTABLE -> WarningKind.UNCONNECTABLE

        PathOutcome.SECTION, PathOutcome.MATCHED, PathOutcome.MANUAL -> null
    }

    /**
     * The path along [stations], and whether all of its hops are connected; [timesOf] gives the travel times of a hop. It
     * is that of the stop pattern [pattern] or, if it is null, that of a main route span of [routeId].
     */
    private fun path(
        stations: List<String>,
        routeId: String,
        pattern: StopPattern?,
        timesOf: (Hop) -> TravelTimes,
    ): Pair<List<LineRun>, Boolean> {
        val unwarned = if (pattern == null) emptySet() else network.leftOut
        val pathed = ArrayList<PathedHop>()
        val runs = ArrayList<LineRun>()
        for ((x, y) in stations.zipWithNext()) {
            val hop = hop(x, y)
            val hopSecs = timesOf(hop).median()
            val found = finder.path(hop.a, hop.b, hopSecs)
            val decision = choices.choice(hop, routeName(routeId))
            val way = if (decision == null) found.way else choices.way(decision)
            outcomes.getOrPut(if (decision == null) found.outcome else PathOutcome.MANUAL) { HashSet() } += hop
            pathed += PathedHop(hop, way, decision != null, found.candidates)
            if (pattern != null) {
                taken.getOrPut(hop) { ArrayList() } += TakenWay(pattern, way, decision != null, found)
            }
            if (decision != null) {
                val tooFast = way!!.passed > 0 && finder.compare(way, hopSecs) == Fit.TOO_FAST
                if (tooFast && pattern != null) {
                    pathingDoubts.add(
                        HopOfRoute(hop, routeName(routeId)),
                        WarningKind.MANUAL_TOO_FAST,
                        listOf(pattern),
                    )
                }
            } else if (hop !in unwarned) {
                doubtByTime(found, hop, hopSecs)?.let { doubt(it, hop, routeId, pattern) }
                if (way != null && isDetour(way, input.stations)) doubt(WarningKind.DETOUR, hop, routeId, pattern)
            }
            if (way != null) runs += if (x == hop.a) way.runs else way.reversed().runs
        }
        if (pathed.none { it.hop in unwarned }) warnReversals(pathed, stations, routeId, pattern)
        return joinRuns(runs) to pathed.all { it.way != null }
    }

    /** The path of the trips of [pattern], without the hops that nothing connects. */
    fun ofPattern(pattern: StopPattern): List<LineRun> =
        path(pattern.stations, pattern.routeId, pattern, pattern.hopTimes::getValue).first

    /** The path of a main route span of [routeId] stopping at [stations], and whether all of its hops are connected. */
    fun ofSpan(routeId: String, stations: List<String>): Pair<List<LineRun>, Boolean> =
        path(stations, routeId, null) { hop -> timesOfRoute(routeId, hop) }

    private fun timesOfRoute(routeId: String, hop: Hop) =
        routeTimes(hop, patternsOfRoute.getValue(routeId).filter { hop in it.hopTimes }).all

    /** Collects the doubts that depend on the paths of all stop patterns; to be called once these are found. */
    fun finish() {
        for ((hop, ways) in taken) {
            if (hop in network.leftOut) continue
            for ((route, ofRoute) in ways.filter { !it.manual }.groupBy { routeName(it.pattern.routeId) }) {
                val byWay = ofRoute.groupBy { it.way?.stations }
                if (byWay.size < 2) continue
                // The doubt is about the trips that take another way than most.
                val main = byWay.maxBy { (_, same) -> same.sumOf { it.pattern.hopTimes.getValue(hop).tripDays } }.key
                val others = ofRoute.filter { it.way?.stations != main }.map { it.pattern }
                pathingDoubts.add(HopOfRoute(hop, route), WarningKind.MIXED_WAYS, others)
            }
        }
        for (hop in network.unfilled) {
            if (hop !in network.sections) continue
            // Only a fast train is evidence of another line: a slow one may be waiting.
            val proven = withHop.getValue(hop).any {
                finder.isFastForOthers(hop.a, hop.b, it.hopTimes.getValue(hop).median())
            }
            if (!proven) sectionDoubts.add(hop, WarningKind.UNPROVEN_SECTION, withHop.getValue(hop))
        }
        val used = taken.values.flatten().mapNotNull {
            it.way
        }.distinct().flatMapTo(HashSet()) { finder.sections(it.runs) }
        for (hop in network.sections.keys - used) {
            sectionDoubts.add(hop, WarningKind.UNUSED_SECTION, withHop.getValue(hop))
        }
    }

    /** The stop patterns with the hop of [decision] for which it is the row to look at. */
    fun concerned(decision: PathingDecision): List<StopPattern> = withHop[decision.key.hop].orEmpty()
        .filter { choices.row(decision.key.hop, routeName(it.routeId)) === decision }

    /** Whether the possible [decision] could be removed without changing a path or hiding a doubt. */
    fun isRedundant(decision: PathingDecision): Boolean {
        val hop = decision.key.hop
        val trial = TripPaths(input, patterns, network, finder, choices.without(decision))
        val way = choices.way(decision)!!.stations
        val concerned = concerned(decision)
        for (pattern in concerned) trial.ofPattern(pattern)
        val routes = concerned.map { it.routeId }.distinct()
        val sameForSpans = routes.all { id ->
            val other = trial.choices.choice(hop, routeName(id))
            val found = other?.let(trial.choices::way) ?: finder.path(hop.a, hop.b, timesOfRoute(id, hop).median()).way
            found?.stations == way
        }
        // The row for all routes silences the same doubts.
        val open = routes.map(::routeName).filter { trial.choices.choice(hop, it) == null }
        val doubted = open.isNotEmpty() &&
            (
                trial.sectionDoubts[hop].isNotEmpty() || open.any {
                    trial.pathingDoubts[HopOfRoute(hop, it)].isNotEmpty()
                }
                )
        return sameForSpans && !doubted && trial.taken.getValue(hop).all { it.way?.stations == way }
    }
}
