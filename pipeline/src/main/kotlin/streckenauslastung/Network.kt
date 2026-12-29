@file:Suppress("ktlint:standard:wrapping") // keeps inline SQL strings compact, see .editorconfig

package streckenauslastung

import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import java.nio.file.Files
import java.nio.file.Path
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.temporal.TemporalAdjusters
import java.util.EnumMap
import java.util.Locale
import kotlin.math.roundToInt
import kotlin.system.exitProcess

/** The default number of dates on which the trips with a hop must run for the 10-date rule. */
private const val DEFAULT_MIN_DATES = 10

/** The default number of paths searched per hop. */
private const val DEFAULT_PATH_CANDIDATES = 5

/**
 * The trips of the route [routeId] that stop at the same [stations] in the same order (a "trip group" in
 * Domain.md, like [TripGroup], but with the times of each trip), with their number on each date and whether one of them
 * has a [weekly] pattern.
 *
 * If the trips are compared week by week (see NetworkDerivation.md, "Comparing week by week"), these are only the trips
 * in the [week] starting on this Monday, else it is null.
 */
internal class TimedTripGroup(
    val routeId: String,
    val stations: List<String>,
    val trips: List<TimedTrip>,
    val tripsOn: Map<LocalDate, Int>,
    val weekly: Boolean,
    val week: LocalDate? = null,
) {
    /** The travel times of each hop. */
    val hopTimes: Map<Hop, TravelTimes> by lazy {
        val times = LinkedHashMap<Hop, TravelTimes>()
        hops(stations).forEachIndexed { i, hop ->
            val ofHop = times.getOrPut(hop) { TravelTimes() }
            for (trip in trips) ofHop.add(trip.secs(i, i + 1), trip.days)
        }
        times
    }
}

/** The trip groups of all [trips]. */
internal fun timedTripGroups(trips: List<LoadedTrip>): List<TimedTripGroup> =
    trips.groupBy { it.routeId to it.stations }.map { (key, same) ->
        TimedTripGroup(key.first, key.second, same.map { it.times }, tripsOn(same), same.any { it.weekly })
    }

/** The trip groups of all [trips], each split into one for every week in which its trips run. */
internal fun weeklyTripGroups(trips: List<LoadedTrip>): List<TimedTripGroup> {
    val byWeek = trips.flatMap { trip -> trip.dates.groupBy(::weekOf).map { (week, dates) -> week to trip.on(dates) } }
        .groupBy({ it.first }, { it.second })
    return byWeek.toSortedMap().flatMap { (week, ofWeek) ->
        timedTripGroups(ofWeek).map { TimedTripGroup(it.routeId, it.stations, it.trips, it.tripsOn, it.weekly, week) }
    }
}

/** The Monday of the week of [date]. */
private fun weekOf(date: LocalDate): LocalDate = date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))

/** The number of [trips] on each date. */
internal fun tripsOn(trips: List<LoadedTrip>): Map<LocalDate, Int> =
    trips.flatMap { it.dates }.groupingBy { it }.eachCount()

/**
 * Whether the trips of all [groups] together meet the 10-date rule (see NetworkDerivation.md, "The regional network"):
 * one of them has a weekly pattern, or they run on at least [minDates] dates.
 */
private fun meetDateRule(groups: List<TimedTripGroup>, minDates: Int) =
    groups.any { it.weekly } || groups.flatMapTo(HashSet()) { it.tripsOn.keys }.size >= minDates

/** For each hop, the trip groups that have it. */
internal fun groupsByHop(groups: List<TimedTripGroup>): Map<Hop, List<TimedTripGroup>> {
    val byHop = LinkedHashMap<Hop, MutableList<TimedTripGroup>>()
    for (group in groups) for (hop in group.hopTimes.keys) byHop.getOrPut(hop) { ArrayList() } += group
    return byHop
}

/** The hops of [groups] that the 10-date rule leaves out. */
internal fun hopsLeftOut(groups: List<TimedTripGroup>, minDates: Int): Set<Hop> =
    groupsByHop(groups).filterValues { !meetDateRule(it, minDates) }.keys

/** The two stations of a hop or line section, without a direction: [a] is the one with the smaller ID. */
internal data class Hop(val a: String, val b: String)

internal fun hop(x: String, y: String) = if (x < y) Hop(x, y) else Hop(y, x)

/** The hops of a trip stopping at [stations], in order. */
internal fun hops(stations: List<String>) = stations.zipWithNext(::hop)

/** The travel times of some trips over the same stretch, each with its trip days; at least one trip once in use. */
internal class TravelTimes {
    private val times = ArrayList<Pair<Long, Long>>()

    /** The trip days of all the trips. */
    var tripDays = 0L
        private set

    fun add(secs: Long, days: Long) {
        tripDays += days
        times += secs to days
    }

    /** Adds all the travel times of [other]. */
    fun add(other: TravelTimes) {
        for ((secs, days) in other.times) add(secs, days)
    }

    /** The median of the travel times, counted in trip days. */
    fun median(): Long = quantile(0.5)

    /** The travel time that the given [share] of the trip days doesn't exceed. */
    fun quantile(share: Double): Long {
        var sum = 0L
        for ((secs, days) in times.sortedBy { it.first }) {
            sum += days
            if (sum >= share * tripDays) return secs
        }
        error("no travel times")
    }
}

/** The travel times of some trips over the same stretch, by the ID of their route. */
internal class RouteTimes {
    private val byRoute = LinkedHashMap<String, TravelTimes>()

    val numRoutes get() = byRoute.size

    /** The trip days of each route. */
    val tripDaysOfRoutes: Map<String, Long> get() = byRoute.mapValues { it.value.tripDays }

    /** The travel times of all routes together. */
    val all = TravelTimes()

    /** The route with the most trip days. */
    val mainRoute: String
        get() = byRoute.entries
            .sortedWith(compareByDescending<Map.Entry<String, TravelTimes>> { it.value.tripDays }.thenBy { it.key })
            .first().key

    fun add(routeId: String, times: TravelTimes) {
        byRoute.getOrPut(routeId) { TravelTimes() }.add(times)
        all.add(times)
    }

    fun add(other: RouteTimes) {
        for ((routeId, times) in other.byRoute) add(routeId, times)
    }

    fun of(routeId: String) = byRoute.getValue(routeId)
}

/** The times of the trips with some hop chain: of [all] of them, and of those in each week. */
internal class ChainTimes {
    val all = RouteTimes()
    private val byWeek = HashMap<LocalDate?, TravelTimes>()

    fun add(group: TimedTripGroup, times: TravelTimes) {
        all.add(group.routeId, times)
        byWeek.getOrPut(group.week) { TravelTimes() }.add(times)
    }

    /** The travel times in [week] only; null if there are no trips then. */
    fun inWeek(week: LocalDate?): TravelTimes? = byWeek[week]

    /** The median travel time in [week], or without trips then, that of all weeks. */
    fun secsIn(week: LocalDate?): Long = (inWeek(week) ?: all.all).median()
}

/** The travel times of [hop] in all [groups]. */
internal fun routeTimes(hop: Hop, groups: Iterable<TimedTripGroup>) = RouteTimes().also { times ->
    for (group in groups) times.add(group.routeId, group.hopTimes.getValue(hop))
}

/** A sequence of [stations] that some warning is about, with the travel times of each of its [parts]. */
internal class Involved(val stations: List<String>, val parts: List<TravelTimes>)

/**
 * What a warning is about, which decides the file that it goes to; the first manual kinds are in both files (see
 * NetworkDerivation.md, "The three files").
 */
internal enum class Topic { LINE_SECTION, PATHING, ODDITY }

/**
 * The kinds of warnings, with the text that explains them in the summary. Those that [move] are about pathing once it is
 * decided that the hop is no line section.
 */
internal enum class WarningKind(val label: String, val topic: Topic, val text: String, val move: Boolean = false) {
    MANUAL("manual", Topic.LINE_SECTION, "there is a manual decision"),
    MANUAL_UNUSED("manual-unused", Topic.LINE_SECTION, "no trip has the hop of a manual decision"),
    MANUAL_REDUNDANT("manual-redundant", Topic.LINE_SECTION, "the heuristic would clearly decide the same"),
    SLOW_HOP("slow-hop", Topic.LINE_SECTION, "a hop is much slower than hop chains with stops in between"),
    RATHER_FAST("rather-fast", Topic.LINE_SECTION, "a hop is rather fast for a train on the existing line"),
    RATHER_SLOW("rather-slow", Topic.LINE_SECTION, "a hop is rather slow for a train that skips stops"),
    UNCONNECTABLE("unconnectable", Topic.LINE_SECTION, "no path through the network connects the two ends of a hop"),
    NO_FAST_PATH(
        "no-fast-path",
        Topic.LINE_SECTION,
        "a hop is too fast for all paths through the network; the shortest is taken",
        move = true,
    ),
    NO_MATCHING_PATH(
        "no-matching-path",
        Topic.LINE_SECTION,
        "a hop is too fast for some paths through the network and too slow for all others; the shortest is taken",
        move = true,
    ),
    FORCED_REVERSAL(
        "forced-reversal",
        Topic.LINE_SECTION,
        "the path of a trip uses a line section twice, and no other path of a hop avoids it",
        move = true,
    ),
    DETOUR("detour", Topic.LINE_SECTION, "the path taken is much longer than the crow flies", move = true),
    UNPROVEN_SECTION(
        "unproven-section",
        Topic.LINE_SECTION,
        "no trip over an elementary line section is at least rather fast for all other paths",
    ),
    UNUSED_SECTION(
        "unused-section",
        Topic.LINE_SECTION,
        "no trip takes a line section, because manual decisions send all of them along another path",
    ),
    MANUAL_IMPOSSIBLE("manual-impossible", Topic.PATHING, "there is no path as given by a manual decision"),
    MANUAL_TOO_FAST("manual-too-fast", Topic.PATHING, "some trips are too fast for the path of a manual decision"),
    AMBIGUOUS_PATHING("ambiguous-pathing", Topic.PATHING, "several paths are possible for a hop"),
    NO_SLOW_PATH("no-slow-path", Topic.PATHING, "a hop is too slow for all paths; the shortest is taken"),
    AVOIDABLE_REVERSAL(
        "avoidable-reversal",
        Topic.PATHING,
        "the path of a trip uses a line section twice, but another path of a hop avoids it",
    ),
    MIXED_PATHS("mixed-paths", Topic.PATHING, "trips of the same route take different paths over the same hop"),
    PARALLEL_LINES("parallel-lines", Topic.ODDITY, "several lines, none a single section, connect two stations"),
    LOOP("loop", Topic.ODDITY, "a line starts and ends at the same junction"),
    RING("ring", Topic.ODDITY, "a line forms a ring without any junction"),
    REPEATED_SECTION(
        "repeated-section",
        Topic.ODDITY,
        "a trip stops at both ends of a line section in both directions",
    ),
    ISOLATED_PART("isolated-part", Topic.ODDITY, "a part of the network is not connected to the rest"),
}

/**
 * Doubts about the hops, or the hops of single routes, given by [keys]: the trip groups concerned by kind of warning.
 */
internal class Doubts<K> {
    private val byKey = LinkedHashMap<K, EnumMap<WarningKind, MutableSet<TimedTripGroup>>>()
    val keys: Set<K> get() = byKey.keys

    fun add(key: K, kind: WarningKind, groups: Iterable<TimedTripGroup>) {
        byKey.getOrPut(key) { EnumMap(WarningKind::class.java) }.getOrPut(kind) { LinkedHashSet() } += groups
    }

    operator fun get(key: K): Map<WarningKind, Set<TimedTripGroup>> = byKey[key].orEmpty()
}

/** A warning of the kind [kind] about the [stations] (the ends of the hop or lines), with what is [involved]. */
internal class NetworkWarning(val kind: WarningKind, val stations: List<String>, val involved: List<Involved>)

/**
 * A line: its [stations] in order, from an end to an end, and the travel times of each of its
 * sections. A ring repeats its first station at the end.
 */
internal class NetLine(val stations: List<String>, val sections: List<TravelTimes>) {
    val isRing get() = stations.first() == stations.last() && stations.size > 2
}

/**
 * The derived network: all [hops] and its line [sections] with their travel times, the hops [leftOut] by the
 * 10-date rule (unless decided to be line sections), its lines, the warnings about them and the [doubts] from its
 * derivation.
 *
 * [decisions] are the manual ones. [heuristicSections] are the hops that would be line sections without the decision
 * about them, but with all others, and [elementary] are those of them that no hop chain fills. [chains] finds the hop
 * chains. [passSavingSecs] is the time a train saves for each station it
 * passes without stopping: the median of (hop chain − hop) / stations in between over the hop chains that a trip
 * group fits, counted in the trip days of the trip group. [weeklySections] are the travel times of the sections in each
 * week in which trips have their hop, if the trips are compared week by week.
 */
internal class Network(
    val hops: Map<Hop, TravelTimes>,
    val sections: Map<Hop, TravelTimes>,
    val leftOut: Set<Hop>,
    val lines: List<NetLine>,
    val warnings: List<NetworkWarning>,
    val doubts: Doubts<Hop>,
    val decisions: Map<Hop, Decision>,
    val heuristicSections: Set<Hop>,
    val elementary: Set<Hop>,
    val chains: HopChains,
    val passSavingSecs: Long,
    private val weeklySections: Map<Pair<Hop, LocalDate>, TravelTimes>,
) {
    /**
     * The median travel time of the line section [hop] in [week]. Without a week or trips in that week, it is the one of
     * all trips.
     */
    fun sectionSecs(hop: Hop, week: LocalDate?): Long =
        (week?.let { weeklySections[hop to it] } ?: sections.getValue(hop)).median()

    /** The new parallel sections: the line sections whose hop is filled by some hop chain. */
    val newParallel: Set<Hop> by lazy {
        sections.keys.filterTo(LinkedHashSet()) { it !in elementary && chains.filling(it).isNotEmpty() }
    }

    val degree: Map<String, Int> = HashMap<String, Int>().also { degree ->
        for (section in sections.keys) for (station in listOf(section.a, section.b)) degree.merge(station, 1, Int::plus)
    }
}

/**
 * What the travel time of the trips of a trip group over a hop says about it (see NetworkDerivation.md, "Deriving the
 * line sections").
 */
private enum class Verdict { DIRECT_LINE, INCONSISTENT, AMBIGUOUS, EXISTING_LINE }

/** A trip group with a hop: the [times] of the hop, and how they compare with each hop chain filling the hop. */
private class JudgedGroup(val group: TimedTripGroup, val times: TravelTimes, val fits: Map<List<String>, Fit>) {
    val verdict = when {
        fits.values.all { it == Fit.TOO_FAST } -> Verdict.DIRECT_LINE
        Fit.FITS in fits.values -> Verdict.EXISTING_LINE
        Fit.RATHER_FAST in fits.values || Fit.RATHER_SLOW in fits.values -> Verdict.AMBIGUOUS
        else -> Verdict.INCONSISTENT
    }
}

/**
 * The trip groups of [judged] by verdict, only with the verdicts that count: those whose trips together meet the
 * 10-date rule, or if there are none, the verdict with the most trip days.
 *
 * Week by week, a weekly pattern is only enough if the trips have the same verdict in all weeks. Otherwise, a single
 * unusual week would count.
 */
private fun countingVerdicts(judged: List<JudgedGroup>, minDates: Int): Map<Verdict, List<JudgedGroup>> {
    val byVerdict = judged.groupBy { it.verdict }.toSortedMap()
    val mixed = judged.filter { it.group.week != null }.groupBy { it.group.routeId to it.group.stations }
        .filterValues { weeks -> weeks.distinctBy { it.verdict }.size > 1 }.keys

    fun counts(same: List<TimedTripGroup>): Boolean {
        val dates = same.flatMapTo(HashSet()) { it.tripsOn.keys }
        return dates.size >= minDates || same.any { it.weekly && (it.routeId to it.stations) !in mixed }
    }
    return byVerdict.filterValues { same -> counts(same.map { it.group }) }.ifEmpty {
        val (verdict, same) = byVerdict.maxBy { (_, same) -> same.sumOf { it.times.tripDays } }
        mapOf(verdict to same)
    }
}

/**
 * Derives the line sections and lines from the trip [groups] (see NetworkDerivation.md, "Deriving the line sections").
 * The hops that the 10-date rule with [minDates] leaves out become no line sections, and the hop chains containing one
 * of them are ignored. [name] gives the name of a station, which orders lines and stations.
 *
 * The [decisions] override this for their hops. The trips left out by [Decision.IGNORE] must not be in [groups].
 *
 * If the [groups] are those of [weeklyTripGroups], each is compared with the hop chains in the same week. A hop chain
 * without trips in that week has the median of all weeks.
 */
internal fun deriveNetwork(
    groups: List<TimedTripGroup>,
    minDates: Int,
    name: (String) -> String,
    limits: SavingLimits,
    decisions: Map<Hop, Decision> = emptyMap(),
): Network {
    val hops = LinkedHashMap<Hop, TravelTimes>()
    for (group in groups) {
        for ((hop, times) in group.hopTimes) hops.getOrPut(hop) { TravelTimes() }.add(times)
    }
    val leftOutByRule = hopsLeftOut(groups, minDates)
    val leftOut = leftOutByRule.filterTo(HashSet()) { decisions[it] != Decision.SECTION }
    val hopChains = HopChains(groups, leftOut)
    val withHop = groupsByHop(groups)
    val doubts = Doubts<Hop>()
    val heuristicSections = HashSet<Hop>()
    val elementary = HashSet<Hop>()
    val sections = LinkedHashMap<Hop, TravelTimes>()
    val savings = TravelTimes()
    for ((hop, hopTimes) in hops) {
        if (decisions[hop] == Decision.SECTION) sections[hop] = hopTimes
        if (hop in leftOutByRule) continue
        val chains = hopChains.filling(hop)
        val secsByWeek = HashMap<LocalDate?, Map<List<String>, Long>>()
        val judged = withHop.getValue(hop).map { group ->
            val times = group.hopTimes.getValue(hop)
            val secs = times.median()
            val chainSecs = secsByWeek.getOrPut(group.week) { chains.mapValues { it.value.secsIn(group.week) } }
            val fits = chainSecs.mapValues { (stations, chain) -> limits.compare(secs, chain, stations.size - 2) }
            for ((stations, fit) in fits) {
                if (fit != Fit.FITS) continue
                savings.add((chainSecs.getValue(stations) - secs) / (stations.size - 2), times.tripDays)
            }
            JudgedGroup(group, times, fits)
        }

        fun doubt(kind: WarningKind, concerned: List<JudgedGroup>) = doubts.add(hop, kind, concerned.map { it.group })
        val verdicts = countingVerdicts(judged, minDates)
        if (Verdict.DIRECT_LINE in verdicts) {
            heuristicSections += hop
            if (chains.isEmpty()) elementary += hop
            if (hop !in decisions) sections[hop] = hopTimes
        } else if (Verdict.INCONSISTENT in verdicts) {
            doubt(WarningKind.SLOW_HOP, verdicts.getValue(Verdict.INCONSISTENT))
        } else {
            val ambiguous = verdicts[Verdict.AMBIGUOUS].orEmpty()
            for ((fit, kind) in listOf(
                Fit.RATHER_FAST to WarningKind.RATHER_FAST,
                Fit.RATHER_SLOW to WarningKind.RATHER_SLOW,
            )) {
                val concerned = ambiguous.filter { fit in it.fits.values }
                if (concerned.isNotEmpty()) doubt(kind, concerned)
            }
        }
    }
    val lines = joinLines(sections, name)
    val order = compareBy<NetworkWarning> { it.kind }.thenBy(stationOrder(name)) { it.stations }
    val warnings = (lineWarnings(lines) + isolatedParts(lines, name)).sortedWith(order)
    return Network(
        hops,
        sections,
        leftOut,
        lines,
        warnings,
        doubts,
        decisions,
        heuristicSections,
        elementary,
        hopChains,
        if (savings.tripDays > 0) savings.median() else 0,
        weeklySections(groups, sections.keys),
    )
}

/** The travel times of the [sections] in each week, without those of groups that are not split by week. */
private fun weeklySections(groups: List<TimedTripGroup>, sections: Set<Hop>): Map<Pair<Hop, LocalDate>, TravelTimes> {
    val weekly = HashMap<Pair<Hop, LocalDate>, TravelTimes>()
    for (group in groups) {
        val week = group.week ?: continue
        for ((hop, times) in group.hopTimes) {
            if (hop in sections) weekly.getOrPut(hop to week) { TravelTimes() }.add(times)
        }
    }
    return weekly
}

/** Finds the hop chains of [groups], without those containing a hop that is [leftOut] by the 10-date rule. */
internal class HopChains(groups: List<TimedTripGroup>, private val leftOut: Set<Hop>) {
    private val at = HashMap<String, MutableList<Pair<TimedTripGroup, Int>>>().also { at ->
        for (group in groups) {
            group.stations.forEachIndexed { i, station -> at.getOrPut(station) { ArrayList() } += group to i }
        }
    }

    /**
     * The hop chains filling [hop], listed from [Hop.a] to [Hop.b], with their travel times. A hop chain stops at each
     * of its stations once.
     */
    fun filling(hop: Hop): Map<List<String>, ChainTimes> {
        val chains = LinkedHashMap<List<String>, ChainTimes>()
        for ((group, i) in at[hop.a].orEmpty()) {
            val stations = group.stations
            for (step in listOf(1, -1)) {
                var k = i + step
                while (k in stations.indices && stations[k] != hop.a && stations[k] != hop.b) k += step
                if (k !in stations.indices || stations[k] != hop.b || (k - i) * step < 2) continue
                val chain = if (step > 0) stations.subList(i, k + 1) else stations.subList(k, i + 1).reversed()
                if (chain.toSet().size < chain.size) continue
                val times = TravelTimes()
                for (trip in group.trips) times.add(trip.secs(i, k), trip.days)
                chains.getOrPut(chain) { ChainTimes() }.add(group, times)
            }
        }
        return chains.filterKeys { stations -> hops(stations).none { it in leftOut } }
    }
}

/** Orders lists of stations by their names, then by their IDs. */
internal fun stationOrder(name: (String) -> String): Comparator<List<String>> = Comparator { x, y ->
    for ((a, b) in x.zip(y)) {
        val byName = name(a).compareTo(name(b))
        if (byName != 0) return@Comparator byName
        val byId = a.compareTo(b)
        if (byId != 0) return@Comparator byId
    }
    x.size - y.size
}

/**
 * Joins the [sections] to lines between junctions and terminals; the sections left over form
 * rings. Each line is listed in the direction in which its stations come first by [stationOrder].
 */
private fun joinLines(sections: Map<Hop, TravelTimes>, name: (String) -> String): List<NetLine> {
    val order = stationOrder(name)
    val neighbours = HashMap<String, MutableList<String>>()
    for (section in sections.keys) {
        neighbours.getOrPut(section.a) { ArrayList() } += section.b
        neighbours.getOrPut(section.b) { ArrayList() } += section.a
    }
    val used = HashSet<Hop>()

    /** Follows the sections from [start] over [first] until a station that is no stopping station, or [start]. */
    fun walk(start: String, first: String): List<String> {
        val stations = arrayListOf(start, first)
        used += hop(start, first)
        while (stations.last() != start && neighbours.getValue(stations.last()).size == 2) {
            val here = stations.last()
            val next = neighbours.getValue(here).firstOrNull { hop(here, it) !in used } ?: break
            used += hop(here, next)
            stations += next
        }
        return stations
    }
    val byName = neighbours.keys.sortedWith(compareBy(order) { listOf(it) })
    val found = ArrayList<List<String>>()
    for (end in byName.filter { neighbours.getValue(it).size != 2 }) {
        for (next in neighbours.getValue(end)) if (hop(end, next) !in used) found += walk(end, next)
    }
    for (start in byName) {
        for (next in neighbours.getValue(start)) if (hop(start, next) !in used) found += walk(start, next)
    }
    return found
        .map { minOf(it, it.reversed(), order) }
        .sortedWith(order)
        .map { stations -> NetLine(stations, stations.zipWithNext { a, b -> sections.getValue(hop(a, b)) }) }
}

/** The warnings about [lines]: parallel lines, loops and rings. */
private fun lineWarnings(lines: List<NetLine>): List<NetworkWarning> {
    fun involved(line: NetLine) = Involved(line.stations, line.sections)
    val warnings = ArrayList<NetworkWarning>()
    for (line in lines) {
        val ends = listOf(line.stations.first(), line.stations.last())
        if (line.isRing) {
            warnings += NetworkWarning(WarningKind.RING, ends.take(1), listOf(involved(line)))
        } else if (ends[0] == ends[1]) {
            warnings += NetworkWarning(WarningKind.LOOP, ends.take(1), listOf(involved(line)))
        }
    }
    val withEnds = lines.filter { it.stations.first() != it.stations.last() }
    for (parallel in withEnds.groupBy { hop(it.stations.first(), it.stations.last()) }.values) {
        if (parallel.size < 2 || parallel.any { it.sections.size == 1 }) continue
        val stations = parallel.first().stations.let { listOf(it.first(), it.last()) }
        warnings += NetworkWarning(WarningKind.PARALLEL_LINES, stations, parallel.map(::involved))
    }
    return warnings
}

/** A warning for each part of the network that is not connected to the largest one, about all of its stations. */
private fun isolatedParts(lines: List<NetLine>, name: (String) -> String): List<NetworkWarning> {
    var parts = emptyList<List<NetLine>>()
    for (line in lines) {
        val (touching, others) = parts.partition { part ->
            part.any { it.stations.first() in line.stations || it.stations.last() in line.stations }
        }
        parts = others + listOf(touching.flatten() + line)
    }

    fun stations(part: List<NetLine>) = part.flatMap { it.stations }.distinct()
    return (parts - setOfNotNull(parts.maxByOrNull { stations(it).size })).map { part ->
        val involved = part.map { Involved(it.stations, it.sections) }
        NetworkWarning(WarningKind.ISOLATED_PART, stations(part).sortedWith(compareBy(name).thenBy { it }), involved)
    }
}

/** The parameters the network is derived with. */
@Serializable
internal class NetworkSource(
    val gtfs: JsonObject?,
    val routeTypes: List<Int>,
    val regionalRailwayAgencies: List<String>,
    val excludedAgencies: List<String>,
    val minDates: Int,
    val limits: SavingLimits,
)

/** The nodes of the network, as columns: one entry per node. */
@Serializable
internal class NetworkNodes(
    val id: List<String>,
    val name: List<String>,
    val lat: List<Int?>,
    val lon: List<Int?>,
    val isStation: List<Boolean>,
)

/** The lines of the network, as columns: one entry per line. */
@Serializable
internal class NetworkLines(
    val nodes: List<List<Int>>,
    val medianSecs: List<List<Long>>,
    val tripDays: List<List<Long>>,
)

/**
 * The file `network.json`: the regional rail network.
 *
 * - [format] is always "streckenauslastung-network"; [version] is raised with every change that
 *   readers have to adapt to.
 * - [source]: the GTFS data set as described by `data/rail/metadata.json5` (null without that file) and
 *   the parameters the network is derived with (see the `network` step in pipeline/ReadMe.md).
 * - Tables are objects of columns of equal length; other tables refer to a row by its index.
 * - [nodes]: the GTFS station ID (after the joins of `stationParts` in `Preprocessing.kt`), name,
 *   latitude and longitude in units of 10⁻⁵ degrees (null where the data has none) and whether the
 *   node is a station. Nodes are sorted by name, then ID. Whether a node is a junction, terminal or
 *   stopping station follows from the number of line sections it connects to.
 * - [lines]: the nodes of each line in order, from an end to an end; a ring repeats its first node at
 *   the end. A line is listed in the direction in which its node names come first alphabetically.
 *   For each section, from one node to the next, `medianSecs` is the median travel time of the
 *   trips over the hop, counted in trip days, and `tripDays` their trip days.
 */
@Serializable
internal class NetworkFile(
    val format: String,
    val version: Int,
    val source: NetworkSource,
    val nodes: NetworkNodes,
    val lines: NetworkLines,
)

internal const val NETWORK_FORMAT = "streckenauslastung-network"
internal const val NETWORK_VERSION = 1

/** The IDs of the nodes of [network] in their order in the network file: by name, then ID. */
internal fun nodeIds(network: Network, stations: Map<String, StationInfo>): List<String> =
    network.lines.flatMap { it.stations }.distinct().sortedWith(compareBy({ stations.getValue(it).name }, { it }))

/** The network file of [network]; [stations] gives the names and coordinates. */
internal fun networkFile(network: Network, stations: Map<String, StationInfo>, source: NetworkSource): NetworkFile {
    val ids = nodeIds(network, stations)
    val index = ids.withIndex().associate { (i, id) -> id to i }

    fun coordinate(degrees: Double?) = degrees?.let { (it * 100_000).roundToInt() }
    val nodes = NetworkNodes(
        ids,
        ids.map { stations.getValue(it).name },
        ids.map { coordinate(stations.getValue(it).lat) },
        ids.map { coordinate(stations.getValue(it).lon) },
        ids.map { true },
    )
    val lines = NetworkLines(
        network.lines.map { line -> line.stations.map(index::getValue) },
        network.lines.map { line -> line.sections.map { it.median() } },
        network.lines.map { line -> line.sections.map { it.tripDays } },
    )
    return NetworkFile(NETWORK_FORMAT, NETWORK_VERSION, source, nodes, lines)
}

/**
 * The report of oddities (see NetworkDerivation.md, "Oddities"), one row per warning in the order of [warnings].
 *
 * Output CSV columns:
 *  - `kind`: the label of its [WarningKind];
 *  - `stations`, `station_ids`: the names and IDs of the stations it is about;
 *  - `involved`: each sequence of stations involved, with the median travel times and trip days of its parts.
 */
internal fun warningsCsv(warnings: List<NetworkWarning>, name: (String) -> String): String = buildString {
    appendLine("kind,stations,station_ids,involved")
    for (warning in warnings) {
        val involved = warning.involved.joinToString("; ") { part ->
            val minutes = part.parts.joinToString(" + ") { times ->
                String.format(Locale.ROOT, "%.1f", times.median() / 60.0)
            }
            val days = part.parts.joinToString(" + ") { it.tripDays.toString() }
            "${part.stations.joinToString(" > ", transform = name)}: $minutes min, $days trip days"
        }
        val fields = listOf(
            warning.kind.label,
            warning.stations.joinToString(" – ", transform = name),
            warning.stations.joinToString(" "),
            involved,
        )
        appendLine(fields.joinToString(",", transform = ::csvField))
    }
}

/** Reads the JSON5 file `metadata.json5` describing the GTFS data set of [railDir]; null if there is none. */
@OptIn(ExperimentalSerializationApi::class)
internal fun gtfsMetadata(railDir: Path): JsonObject? {
    val file = railDir.resolve("metadata.json5")
    if (!Files.exists(file)) return null
    val json5 = Json {
        isLenient = true
        allowComments = true
        allowTrailingComma = true
    }
    return json5.decodeFromString<JsonObject>(Files.readString(file))
}

/**
 * Derives the regional network from the rail data in [railDir] and writes it to [outFile] (see
 * [NetworkFile]), the routes on it to [routesFile] (see [RoutesFile]) and the warnings about both to three files in
 * [reportsDir]: [SECTION_DOUBTS_FILE] (see [sectionDoubtsCsv]), [PATHING_DOUBTS_FILE] (see [pathingDoubtsCsv]) and
 * [ODDITIES_FILE] (see [warningsCsv]). [sectionsFile] and [pathingFile] are the manual input files for line sections and
 * for pathing, which don't have to exist. [pathCandidates] is the number of paths searched per hop.
 *
 * If there are trips longer than [maxTripKm], unknown agencies with routes of the type "Railway" or mistakes in the input
 * files, it prints them as errors and returns false without writing anything.
 */
fun network(
    railDir: Path,
    outFile: Path,
    routesFile: Path,
    reportsDir: Path,
    sectionsFile: Path? = null,
    pathingFile: Path? = null,
    limits: SavingLimits = SavingLimits(),
    minDates: Int = DEFAULT_MIN_DATES,
    pathCandidates: Int = DEFAULT_PATH_CANDIDATES,
    maxTripKm: Int = MAX_REGIONAL_TRIP_KM,
): Boolean {
    val input = loadRegionalTrips(railDir)
    val overlong = overlongTrips(input, maxTripKm)
    val manual = readLineSectionDecisions(sectionsFile, input.stations)
    val manualPathing = readPathingDecisions(pathingFile, input.stations)
    val inputErrors = manual.errors.map { "$sectionsFile, $it" } + manualPathing.errors.map { "$pathingFile, $it" }
    val unknownAgencies = input.unknownRailwayAgencies
    if (overlong.isNotEmpty() || unknownAgencies.isNotEmpty() || inputErrors.isNotEmpty()) {
        for (trips in overlong) System.err.println("ERROR: regional trips longer than $maxTripKm km: $trips")
        if (overlong.isNotEmpty()) {
            System.err.println("Add long-distance trains to agenciesNotRegional in RouteTypes.kt.")
        }
        for (agency in unknownAgencies) {
            System.err.println("ERROR: unknown agency with routes of the type \"Railway\": $agency")
        }
        if (unknownAgencies.isNotEmpty()) {
            System.err.println("Add them to regionalRailwayAgencies or otherRailwayAgencies in RouteTypes.kt.")
        }
        for (error in inputErrors) System.err.println("ERROR: $error")
        System.err.println("Nothing written.")
        return false
    }
    for (f in listOf(outFile, routesFile)) f.toAbsolutePath().parent?.let { Files.createDirectories(it) }
    Files.createDirectories(reportsDir)
    val decisions = manual.decisions.mapValues { it.value.decision }
    val allGroups = timedTripGroups(input.trips)
    val used = withoutIgnored(input, decisions)
    val groups = timedTripGroups(used.trips)

    fun name(id: String) = input.stations[id]?.name ?: id
    val network = deriveNetwork(groups, minDates, ::name, limits, decisions)
    val finder = PathFinder(network, limits, pathCandidates)
    val source = NetworkSource(
        gtfsMetadata(railDir),
        regionalRouteTypes,
        regionalRailwayAgencies.toList(),
        excludedAgencies.toList(),
        minDates,
        limits,
    )
    val networkRoutes = deriveRoutes(used, groups, network, finder, manualPathing.decisions)
    val sectionRows = sectionRows(input, allGroups, manual.decisions, network, networkRoutes, finder, limits)
    val warnings = (network.warnings + networkRoutes.warnings)
        .sortedWith(compareBy<NetworkWarning> { it.kind }.thenBy(stationOrder(::name)) { it.stations })
    val pathingRows = pathingRows(used, groups, networkRoutes.paths, finder)
    val json = Json { encodeDefaults = true }
    Files.writeString(outFile, json.encodeToString(networkFile(network, input.stations, source)) + "\n")
    val routesSource = RoutesSource(pathCandidates, network.passSavingSecs)
    val ids = nodeIds(network, input.stations)
    Files.writeString(routesFile, Json.encodeToString(routesFile(networkRoutes, ids, routesSource)) + "\n")
    Files.writeString(reportsDir.resolve(SECTION_DOUBTS_FILE), sectionDoubtsCsv(sectionRows))
    Files.writeString(reportsDir.resolve(PATHING_DOUBTS_FILE), pathingDoubtsCsv(pathingRows, ::name))
    Files.writeString(reportsDir.resolve(ODDITIES_FILE), warningsCsv(warnings, ::name))

    val routes = used.trips.map { it.routeId }.toSet()
    println("%,d regional trips left out for missing times".format(input.untimed))
    println("%,d regional trips left out by manual decisions".format(input.trips.size - used.trips.size))
    println(
        "%,d regional trips in %,d trip groups of %,d routes; the 10-date rule leaves out %,d of %,d hops"
            .format(used.trips.size, groups.size, routes.size, network.leftOut.size, network.hops.size),
    )
    val degrees = network.degree.values
    println(
        "%,d line sections between %,d stations: %,d junctions, %,d terminals, %,d stopping stations".format(
            network.sections.size,
            degrees.size,
            degrees.count { it >= 3 },
            degrees.count { it == 1 },
            degrees.count { it == 2 },
        ),
    )
    println("%,d lines -> %s".format(network.lines.size, outFile))
    println("%d s saved per station passed without stopping".format(network.passSavingSecs))
    println("hops of trip groups and main route spans by how their path was found:")
    for (outcome in PathOutcome.entries) {
        println("  %,6d %s".format(networkRoutes.outcomes[outcome] ?: 0, outcome.text))
    }
    val nodes = ids.toSet()
    val summary = "%,d routes, %,d main route spans (%,d without a path), " +
        "%,d regional hub stations (%,d of them no node)"
    println(
        "$summary -> %s".format(
            networkRoutes.routes.size,
            networkRoutes.spans.size,
            networkRoutes.spans.count { it.path == null },
            networkRoutes.hubs.size,
            networkRoutes.hubs.count { it.stationId !in nodes },
            routesFile,
        ),
    )

    fun printKinds(kinds: List<WarningKind>) {
        for ((kind, number) in kinds.groupingBy { it }.eachCount().toSortedMap()) {
            println("  %,6d %s: %s".format(number, kind.label, kind.text))
        }
    }
    println("%,d hops -> %s".format(sectionRows.size, reportsDir.resolve(SECTION_DOUBTS_FILE)))
    printKinds(sectionRows.flatMap { it.reasons })
    val cases = pathingRows.distinctBy { it.case }
    println(
        "%,d pairs of hop and route, %,d paths -> %s"
            .format(cases.size, pathingRows.size, reportsDir.resolve(PATHING_DOUBTS_FILE)),
    )
    printKinds(cases.flatMap { it.case.reasons })
    println("%,d warnings -> %s".format(warnings.size, reportsDir.resolve(ODDITIES_FILE)))
    printKinds(warnings.map { it.kind })
    return true
}

fun main(args: Array<String>) {
    require(args.size == 9) {
        "usage: Network <rail-parquet-dir> <out-json> <routes-json> <reports-dir> <line-section-decisions-csv> " +
            "<pathing-decisions-csv> <limits> <min-dates> <path-candidates>"
    }
    val written = network(
        Path.of(args[0]),
        Path.of(args[1]),
        Path.of(args[2]),
        Path.of(args[3]),
        Path.of(args[4]),
        Path.of(args[5]),
        SavingLimits.parse(args[6]),
        // Empty if not given.
        if (args[7].isEmpty()) DEFAULT_MIN_DATES else args[7].toInt(),
        if (args[8].isEmpty()) DEFAULT_PATH_CANDIDATES else args[8].toInt(),
    )
    if (!written) exitProcess(1)
}
