@file:Suppress("ktlint:standard:wrapping") // keeps inline SQL strings compact, see .editorconfig

package streckenauslastung

import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import java.nio.file.Files
import java.nio.file.Path
import java.time.LocalDate
import java.util.Locale
import kotlin.math.roundToInt
import kotlin.system.exitProcess

/**
 * The trips of the route [routeId] that stop at the same [stations] in the same order (a "trip group" in
 * pipeline/spec.md), with their number on each date and whether one of them has a [weekly] pattern.
 */
internal class StopPattern(
    val routeId: String,
    val stations: List<String>,
    val trips: List<TimedTrip>,
    val tripsOn: Map<LocalDate, Int>,
    val weekly: Boolean,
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

/** The stop patterns of all [trips]. */
internal fun stopPatterns(trips: List<LoadedTrip>): List<StopPattern> =
    trips.groupBy { it.routeId to it.stations }.map { (key, same) ->
        StopPattern(key.first, key.second, same.map { it.times }, tripsOn(same), same.any { it.weekly })
    }

/** The number of [trips] on each date. */
internal fun tripsOn(trips: List<LoadedTrip>): Map<LocalDate, Int> =
    trips.flatMap { it.dates }.groupingBy { it }.eachCount()

/**
 * Whether the trips of all [patterns] together meet the 10-date rule (see pipeline/spec.md, "Derivation from regional
 * train data only"): one of them has a weekly pattern, or they run on at least [minDates] dates.
 */
private fun meetDateRule(patterns: List<StopPattern>, minDates: Int) =
    patterns.any { it.weekly } || patterns.flatMapTo(HashSet()) { it.tripsOn.keys }.size >= minDates

/** For each hop, the stop patterns that have it. */
private fun patternsByHop(patterns: List<StopPattern>): Map<Hop, List<StopPattern>> {
    val byHop = LinkedHashMap<Hop, MutableList<StopPattern>>()
    for (pattern in patterns) for (hop in pattern.hopTimes.keys) byHop.getOrPut(hop) { ArrayList() } += pattern
    return byHop
}

/** The hops of [patterns] that the 10-date rule leaves out. */
internal fun hopsLeftOut(patterns: List<StopPattern>, minDates: Int): Set<Hop> =
    patternsByHop(patterns).filterValues { !meetDateRule(it, minDates) }.keys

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
    fun median(): Long {
        var sum = 0L
        for ((secs, days) in times.sortedBy { it.first }) {
            sum += days
            if (2 * sum >= tripDays) return secs
        }
        error("no travel times")
    }
}

/** A sequence of [stations] that some warning is about, with the travel times of each of its [parts]. */
internal class Involved(val stations: List<String>, val parts: List<TravelTimes>)

/** The kinds of warnings, with the text that explains them in the report. */
internal enum class WarningKind(val label: String, val text: String) {
    SLOW_HOP("slow-hop", "a hop is much slower than hop chains with stops in between"),
    RATHER_FAST("rather-fast", "ambiguous line section: a hop is rather fast for a train on the existing line"),
    RATHER_SLOW("rather-slow", "ambiguous line section: a hop is rather slow for a train that skips stops"),
    PARALLEL_LINES("parallel-lines", "two or more lines connect the same two stations"),
    LOOP("loop", "a line starts and ends at the same junction"),
    RING("ring", "a line forms a ring without any junction"),
    UNCONNECTABLE("unconnectable", "no way through the network connects the two stations of a hop"),
    AMBIGUOUS_PATHING("ambiguous-pathing", "several ways can be the path of a hop"),
    NO_SLOW_WAY("no-slow-way", "a hop is too slow for all ways through the network; the shortest is taken"),
    NO_FAST_WAY("no-fast-way", "a hop is too fast for all ways through the network; the shortest is taken"),
    NO_MATCHING_WAY(
        "no-matching-way",
        "a hop is too fast for some ways through the network and too slow for all others; the shortest is taken",
    ),
    REVERSAL("reversal", "the path of a stop pattern or route span uses a line section twice"),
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
 * 10-date rule, its lines and the warnings. [passSavingSecs] is the time a train saves for each station it
 * passes without stopping: the median of (hop chain − hop) / stations in between over the hop chains that a stop
 * pattern fits, counted in the trip days of the stop pattern.
 */
internal class Network(
    val hops: Map<Hop, TravelTimes>,
    val sections: Map<Hop, TravelTimes>,
    val leftOut: Set<Hop>,
    val lines: List<NetLine>,
    val warnings: List<NetworkWarning>,
    val passSavingSecs: Long,
) {
    val degree: Map<String, Int> = HashMap<String, Int>().also { degree ->
        for (section in sections.keys) for (station in listOf(section.a, section.b)) degree.merge(station, 1, Int::plus)
    }
}

/** What the travel time of the trips of a stop pattern over a hop says about it (see pipeline/spec.md, "Step 1"). */
private enum class Verdict { DIRECT_LINE, INCONSISTENT, AMBIGUOUS, EXISTING_LINE }

/** A stop pattern with a hop: the [times] of the hop, and how they compare with each hop chain filling the hop. */
private class JudgedPattern(val pattern: StopPattern, val times: TravelTimes, val fits: Map<List<String>, Fit>) {
    val verdict = when {
        fits.values.all { it == Fit.TOO_FAST } -> Verdict.DIRECT_LINE
        Fit.FITS in fits.values -> Verdict.EXISTING_LINE
        Fit.RATHER_FAST in fits.values || Fit.RATHER_SLOW in fits.values -> Verdict.AMBIGUOUS
        else -> Verdict.INCONSISTENT
    }
}

/**
 * The stop patterns of [judged] by verdict, only with the verdicts that count: those whose trips together meet the
 * 10-date rule, or if there are none, the verdict with the most trip days.
 */
private fun countingVerdicts(judged: List<JudgedPattern>, minDates: Int): Map<Verdict, List<JudgedPattern>> {
    val byVerdict = judged.groupBy { it.verdict }.toSortedMap()
    return byVerdict.filterValues { same -> meetDateRule(same.map { it.pattern }, minDates) }.ifEmpty {
        val (verdict, same) = byVerdict.maxBy { (_, same) -> same.sumOf { it.times.tripDays } }
        mapOf(verdict to same)
    }
}

/**
 * Derives the line sections and lines from the stop [patterns] (see pipeline/spec.md, "Step 1: deriving the line
 * sections"). The hops that the 10-date rule with [minDates] leaves out become no line sections, and the hop chains
 * containing one of them are ignored. [name] gives the name of a station, which orders lines and stations.
 */
internal fun deriveNetwork(
    patterns: List<StopPattern>,
    minDates: Int,
    name: (String) -> String,
    limits: SavingLimits,
): Network {
    val hops = LinkedHashMap<Hop, TravelTimes>()
    val at = HashMap<String, MutableList<Pair<StopPattern, Int>>>()
    for (pattern in patterns) {
        pattern.stations.forEachIndexed { i, station -> at.getOrPut(station) { ArrayList() } += pattern to i }
        for ((hop, times) in pattern.hopTimes) hops.getOrPut(hop) { TravelTimes() }.add(times)
    }
    val leftOut = hopsLeftOut(patterns, minDates)
    val withHop = patternsByHop(patterns)
    val warnings = ArrayList<NetworkWarning>()
    val sections = LinkedHashMap<Hop, TravelTimes>()
    val savings = TravelTimes()
    for ((hop, hopTimes) in hops) {
        if (hop in leftOut) continue
        val chains = hopChains(hop, at).filterKeys { stations -> hops(stations).none { it in leftOut } }
        val chainSecs = chains.mapValues { it.value.median() }
        val judged = withHop.getValue(hop).map { pattern ->
            val times = pattern.hopTimes.getValue(hop)
            val secs = times.median()
            val fits = chainSecs.mapValues { (stations, chain) -> limits.compare(secs, chain, stations.size - 2) }
            for ((stations, fit) in fits) {
                if (fit != Fit.FITS) continue
                savings.add((chainSecs.getValue(stations) - secs) / (stations.size - 2), times.tripDays)
            }
            JudgedPattern(pattern, times, fits)
        }

        fun warn(kind: WarningKind, concerned: List<JudgedPattern>) {
            val ends = listOf(hop.a, hop.b)
            val times = TravelTimes().also { sum -> for (one in concerned) sum.add(one.times) }
            val shown = chains.filterKeys { chain -> concerned.any { it.fits.getValue(chain) != Fit.TOO_FAST } }
            val shownChains = shown.map { (stations, all) -> Involved(stations, listOf(all)) }
            warnings += NetworkWarning(kind, ends, hopInvolved(ends, hopTimes, times) + shownChains)
        }
        val verdicts = countingVerdicts(judged, minDates)
        if (Verdict.DIRECT_LINE in verdicts) {
            sections[hop] = hopTimes
        } else if (Verdict.INCONSISTENT in verdicts) {
            warn(WarningKind.SLOW_HOP, verdicts.getValue(Verdict.INCONSISTENT))
        } else {
            val ambiguous = verdicts[Verdict.AMBIGUOUS].orEmpty()
            for ((fit, kind) in listOf(
                Fit.RATHER_FAST to WarningKind.RATHER_FAST,
                Fit.RATHER_SLOW to WarningKind.RATHER_SLOW,
            )) {
                val concerned = ambiguous.filter { fit in it.fits.values }
                if (concerned.isNotEmpty()) warn(kind, concerned)
            }
        }
    }
    val lines = joinLines(sections, name)
    warnings += lineWarnings(lines)
    val order = compareBy<NetworkWarning> { it.kind }.thenBy(stationOrder(name)) { it.stations }
    val passSavingSecs = if (savings.tripDays > 0) savings.median() else 0
    return Network(hops, sections, leftOut, lines, warnings.sortedWith(order), passSavingSecs)
}

/** The hop with the given [ends] in a warning: the travel times of [all] trips, then those [concerned] if they differ. */
internal fun hopInvolved(ends: List<String>, all: TravelTimes, concerned: TravelTimes): List<Involved> =
    listOf(all, concerned).distinctBy { it.tripDays }.map { Involved(ends, listOf(it)) }

/**
 * The hop chains of the patterns in [at] between the two ends of [hop], listed from [Hop.a] to
 * [Hop.b], with their travel times. A hop chain stops at each of its stations once.
 */
private fun hopChains(hop: Hop, at: Map<String, List<Pair<StopPattern, Int>>>): Map<List<String>, TravelTimes> {
    val chains = LinkedHashMap<List<String>, TravelTimes>()
    for ((pattern, i) in at[hop.a].orEmpty()) {
        val stations = pattern.stations
        for (step in listOf(1, -1)) {
            var k = i + step
            while (k in stations.indices && stations[k] != hop.a && stations[k] != hop.b) k += step
            if (k !in stations.indices || stations[k] != hop.b || (k - i) * step < 2) continue
            val chain = if (step > 0) stations.subList(i, k + 1) else stations.subList(k, i + 1).reversed()
            if (chain.toSet().size < chain.size) continue
            val times = chains.getOrPut(chain) { TravelTimes() }
            for (trip in pattern.trips) times.add(trip.secs(i, k), trip.days)
        }
    }
    return chains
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
        if (parallel.size < 2) continue
        val stations = parallel.first().stations.let { listOf(it.first(), it.last()) }
        warnings += NetworkWarning(WarningKind.PARALLEL_LINES, stations, parallel.map(::involved))
    }
    return warnings
}

/** The parameters the network is derived with. */
@Serializable
internal class NetworkSource(
    val gtfs: JsonObject?,
    val routeTypes: List<Int>,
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
 * The warnings report: one row per warning with its kind, the names and IDs of the stations it is
 * about, and for each sequence of stations involved the median travel times and trip days of its parts.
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
 * [NetworkFile]), the routes on it to [servicesFile] (see [ServicesFile]) and the warnings about both to
 * [warningsFile] (see [warningsCsv]). [pathCandidates] is the number of ways searched per hop.
 *
 * If there are trips longer than [maxTripKm], it prints them as errors and returns false without writing anything.
 */
fun network(
    railDir: Path,
    outFile: Path,
    servicesFile: Path,
    warningsFile: Path,
    limits: SavingLimits = SavingLimits(),
    minDates: Int = 10,
    pathCandidates: Int = 5,
    maxTripKm: Int = MAX_REGIONAL_TRIP_KM,
): Boolean {
    val input = loadRegionalTrips(railDir)
    val overlong = overlongTrips(input, maxTripKm)
    if (overlong.isNotEmpty()) {
        for (trips in overlong) System.err.println("ERROR: regional trips longer than $maxTripKm km: $trips")
        System.err.println("Nothing written. Add long-distance trains to agenciesNotRegional in RouteTypes.kt.")
        return false
    }
    for (f in listOf(outFile, servicesFile, warningsFile)) {
        f.toAbsolutePath().parent?.let { Files.createDirectories(it) }
    }
    val patterns = stopPatterns(input.trips)

    fun name(id: String) = input.stations[id]?.name ?: id
    val network = deriveNetwork(patterns, minDates, ::name, limits)
    val source = NetworkSource(
        gtfsMetadata(railDir),
        regionalRouteTypes,
        excludedAgencies.toList(),
        minDates,
        limits,
    )
    val services = deriveServices(input, patterns, network, PathFinder(network, limits, pathCandidates))
    val warnings = (network.warnings + services.warnings)
        .sortedWith(compareBy<NetworkWarning> { it.kind }.thenBy(stationOrder(::name)) { it.stations })
    val json = Json { encodeDefaults = true }
    Files.writeString(outFile, json.encodeToString(networkFile(network, input.stations, source)) + "\n")
    val servicesSource = ServicesSource(pathCandidates, network.passSavingSecs)
    val ids = nodeIds(network, input.stations)
    Files.writeString(servicesFile, Json.encodeToString(servicesFile(services, ids, servicesSource)) + "\n")
    Files.writeString(warningsFile, warningsCsv(warnings, ::name))

    val routes = input.trips.map { it.routeId }.toSet()
    println("%,d regional trips left out for missing times".format(input.untimed))
    println(
        "%,d regional trips in %,d stop patterns of %,d routes; the 10-date rule leaves out %,d of %,d hops"
            .format(input.trips.size, patterns.size, routes.size, network.leftOut.size, network.hops.size),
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
    println("hops of stop patterns and main route spans by how their path was found:")
    for (outcome in PathOutcome.entries) {
        println("  %,6d %s".format(services.outcomes[outcome] ?: 0, outcome.text))
    }
    val nodes = ids.toSet()
    val summary = "%,d routes, %,d main route spans (%,d without a path), " +
        "%,d regional hub stations (%,d of them no node)"
    println(
        "$summary -> %s".format(
            services.routes.size,
            services.spans.size,
            services.spans.count { it.path == null },
            services.hubs.size,
            services.hubs.count { it.stationId !in nodes },
            servicesFile,
        ),
    )
    println("%,d warnings -> %s".format(warnings.size, warningsFile))
    for ((kind, ofKind) in warnings.groupBy { it.kind }) {
        println("  %,6d %s: %s".format(ofKind.size, kind.label, kind.text))
    }
    return true
}

fun main(args: Array<String>) {
    require(args.size == 7) {
        "usage: Network <rail-parquet-dir> <out-json> <services-json> <warnings-csv> " +
            "<limits> <min-dates> <path-candidates>"
    }
    val written = network(
        Path.of(args[0]),
        Path.of(args[1]),
        Path.of(args[2]),
        Path.of(args[3]),
        SavingLimits.parse(args[4]),
        args[5].toInt(),
        args[6].toInt(),
    )
    if (!written) exitProcess(1)
}
