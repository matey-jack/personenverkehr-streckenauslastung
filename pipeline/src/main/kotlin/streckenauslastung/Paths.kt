package streckenauslastung

import java.time.LocalDate
import java.util.PriorityQueue
import kotlin.math.abs

/** A run along the line [line] from its node at position [from] to that at [to]; from > to runs against its listing. */
internal data class LineRun(val line: Int, val from: Int, val to: Int)

/**
 * A path from one station to another: its [runs], the [stations] along it including both ends, and [secs], the
 * sum of the median travel times of its sections.
 */
internal class NetworkPath(val runs: List<LineRun>, val stations: List<String>, val secs: Long) {
    /** The number of stations passed between the two ends. */
    val passed get() = stations.size - 2

    /** The lines used. */
    val lines get() = runs.map { it.line }.toSet()

    /** The same path in the other direction. */
    fun reversed() = NetworkPath(runs.reversed().map { LineRun(it.line, it.to, it.from) }, stations.reversed(), secs)
}

/** How the path of a hop was found. */
internal enum class PathOutcome(val text: String) {
    SECTION("the hop is a line section"),
    MATCHED("one path matches the travel time best"),
    AMBIGUOUS_SECTION("the hop is a line section, but fits another path as well"),
    AMBIGUOUS("several paths match the travel time about equally well, or none fits and several are possible"),
    TOO_SLOW("the hop is too slow for all paths; the shortest is taken"),
    TOO_FAST("the hop is too fast for all paths; the shortest is taken"),
    NO_MATCH("the hop is too fast for some paths and too slow for all others; the shortest is taken"),
    UNCONNECTABLE("no path connects the two stations"),
    MANUAL("a manual decision gives the path"),
}

/**
 * What the heuristic finds for a hop: its [outcome] and the path taken, [path] (null if unconnectable). [candidates]
 * are the paths that the hop fits, best match first; if it fits none, those that are possible, or else all paths
 * searched. For a line section, they are the other paths that the hop fits.
 */
internal class HopPathing(val outcome: PathOutcome, val path: NetworkPath?, val candidates: List<NetworkPath>)

/**
 * Finds the paths of hops through the lines of [network] (see NetworkDerivation.md, "Finding the path of a trip"): a
 * hop that is a line section takes it; for any other hop, the [maxCandidates] shortest simple paths are searched on the
 * graph of the line ends and the two ends of the hop, and of those that the hop fits by the [limits], the one whose
 * estimated time matches the hop best is taken. The line sections have their travel times in [week], if one is given.
 */
internal class PathFinder(
    private val network: Network,
    private val limits: SavingLimits,
    private val maxCandidates: Int,
    private val week: LocalDate? = null,
) {
    private val lines = network.lines
    private val ofWeeks = HashMap<LocalDate, PathFinder>()

    /** The finder for the trips in [week], or for all trips if it is null. */
    fun forWeek(week: LocalDate?): PathFinder = when (week) {
        this.week -> this
        null -> error("this is only for the week of ${this.week}")
        else -> ofWeeks.getOrPut(week) { PathFinder(network, limits, maxCandidates, week) }
    }

    /** For each line, the sum of the medians of its sections up to each position. */
    private val cumulative: List<LongArray> = lines.map { line ->
        val sums = LongArray(line.stations.size)
        line.stations.zipWithNext(::hop).forEachIndexed { i, section ->
            sums[i + 1] = sums[i] + network.sectionSecs(section, week)
        }
        sums
    }

    /** For each station, its places on the lines: (line, position). */
    private val places = HashMap<String, MutableList<Pair<Int, Int>>>().also { places ->
        lines.forEachIndexed { l, line ->
            line.stations.forEachIndexed { p, station -> places.getOrPut(station) { ArrayList() } += l to p }
        }
    }

    /** For each line section, its line and the position of its first node there. */
    private val sectionPlaces = HashMap<Hop, Pair<Int, Int>>().also { at ->
        lines.forEachIndexed { l, line ->
            for (i in 0 until line.stations.size - 1) at[hop(line.stations[i], line.stations[i + 1])] = l to i
        }
    }

    private val candidateCache = HashMap<Triple<String, String, Long>, List<NetworkPath>>()

    /** The node at position [p] of line [l]. */
    private fun station(l: Int, p: Int) = lines[l].stations[p]

    private fun secs(run: LineRun) = abs(cumulative[run.line][run.to] - cumulative[run.line][run.from])

    /** The stations along [runs], starting at [start]. */
    private fun stationsAlong(start: String, runs: List<LineRun>): List<String> {
        val stations = arrayListOf(start)
        for (run in runs) {
            val step = if (run.to > run.from) 1 else -1
            var p = run.from
            while (p != run.to) {
                p += step
                stations += station(run.line, p)
            }
        }
        return stations
    }

    private data class Edge(val to: String, val run: LineRun, val secs: Long)

    /**
     * The edges from [node] of the search from [x] to [y]: along each line through it, in both directions,
     * to the next line end or to [y]. An edge that would pass [x] or anything [barred] is left out.
     */
    private fun edges(node: String, x: String, y: String, barred: Barred?): List<Edge> {
        val edges = ArrayList<Edge>()
        for ((l, p) in places[node].orEmpty()) {
            val last = lines[l].stations.lastIndex
            for (step in listOf(1, -1)) {
                var q = p + step
                while (q in 0..last) {
                    val s = station(l, q)
                    if (s == x || (barred != null && barred.blocks(station(l, q - step), s))) break
                    if (s == y || q == 0 || q == last) {
                        val run = LineRun(l, p, q)
                        edges += Edge(s, run, secs(run))
                        break
                    }
                    q += step
                }
            }
        }
        return edges
    }

    /**
     * The shortest path from [source] to [y] in the search from [x], avoiding [bannedNodes] and starting with no run
     * of [bannedRuns] and without anything [barred]; null if there is none that takes at most [maxSecs].
     */
    private fun shortest(
        source: String,
        x: String,
        y: String,
        bannedNodes: Set<String>,
        bannedRuns: Set<LineRun>,
        maxSecs: Long,
        barred: Barred? = null,
    ): List<Edge>? {
        val dist = HashMap<String, Long>()
        val previous = HashMap<String, Pair<String, Edge>>()
        val queue = PriorityQueue<Pair<Long, String>>(compareBy({ it.first }, { it.second }))
        dist[source] = 0
        queue += 0L to source
        while (queue.isNotEmpty()) {
            val (d, node) = queue.poll()
            if (d > dist.getValue(node)) continue
            if (node == y) {
                val edges = ArrayList<Edge>()
                var at = y
                while (at != source) {
                    val (from, edge) = previous.getValue(at)
                    edges += edge
                    at = from
                }
                return edges.reversed()
            }
            for (edge in edges(node, x, y, barred)) {
                if (edge.to in bannedNodes || (node == source && edge.run in bannedRuns)) continue
                val next = d + edge.secs
                if (next <= maxSecs && next < (dist[edge.to] ?: Long.MAX_VALUE)) {
                    dist[edge.to] = next
                    previous[edge.to] = node to edge
                    queue += next to edge.to
                }
            }
        }
        return null
    }

    /**
     * The [maxCandidates] shortest paths from [x] to [y] that pass no station twice, shortest first (Yen's
     * algorithm on the graph of [edges]), without those taking longer than [maxSecs].
     */
    fun candidates(x: String, y: String, maxSecs: Long = Long.MAX_VALUE): List<NetworkPath> =
        candidateCache.getOrPut(Triple(x, y, maxSecs)) {
            val first = shortest(x, x, y, emptySet(), emptySet(), maxSecs) ?: return@getOrPut emptyList()
            val found = arrayListOf(first)
            val seen = hashSetOf(first)
            val queue = PriorityQueue<List<Edge>>(compareBy({ path -> path.sumOf { it.secs } }, { it.toString() }))
            while (found.size < maxCandidates) {
                val previous = found.last()
                for (i in previous.indices) {
                    val root = previous.subList(0, i)
                    val spur = if (i == 0) x else root.last().to
                    val bannedRuns = found.filter { it.size > i && it.subList(0, i) == root }.map { it[i].run }.toSet()
                    val bannedNodes = (listOf(x) + root.map { it.to }).dropLast(1).toSet()
                    val rest =
                        shortest(spur, x, y, bannedNodes, bannedRuns, maxSecs - root.sumOf { it.secs }) ?: continue
                    val path = root + rest
                    if (seen.add(path)) queue += path
                }
                found += queue.poll() ?: break
            }
            found
                .map { edges -> edges.map { it.run } }
                .map { runs -> NetworkPath(runs, stationsAlong(x, runs), runs.sumOf(::secs)) }
                .filter { it.stations.toSet().size == it.stations.size }
        }

    /** The line section between [x] and [y] itself as a path; null if there is none. */
    fun direct(x: String, y: String): NetworkPath? = sectionPlaces[hop(x, y)]?.let { (l, i) ->
        val run = if (station(l, i) == x) LineRun(l, i, i + 1) else LineRun(l, i + 1, i)
        NetworkPath(listOf(run), listOf(x, y), secs(run))
    }

    /**
     * The path from [x] to [y] passing the stations [via] in this order: put together from the shortest paths from each
     * of these stations to the next one that pass no station twice, nor the line section between [x] and [y]. Null if
     * there is none that takes at most [maxSecs]. In the other direction, the path is the same.
     */
    fun pathVia(x: String, y: String, via: List<String>, maxSecs: Long = Long.MAX_VALUE): NetworkPath? {
        if (x > y) return pathVia(y, x, via.reversed(), maxSecs)?.reversed()
        val stops = via + y
        val runs = ArrayList<LineRun>()
        val passed = linkedSetOf(x)
        var at = x
        var secs = 0L
        stops.forEachIndexed { i, stop ->
            if (stop in passed) return null
            val barred = Barred(passed + stops.drop(i + 1), hop(x, y))
            val part = shortest(at, at, stop, emptySet(), emptySet(), maxSecs - secs, barred) ?: return null
            runs += part.map { it.run }
            secs += part.sumOf { it.secs }
            passed += stationsAlong(at, part.map { it.run })
            at = stop
        }
        return NetworkPath(joinRuns(runs), stationsAlong(x, runs), secs)
    }

    /**
     * The fewest stations for which [pathVia] gives exactly [path], preferring those with the highest [weight]. Null if
     * not even all of its stations do, because some line section on it is slower than another path between its ends.
     * Empty for the line section between the two ends itself.
     */
    fun viaFor(path: NetworkPath, weight: (String) -> Long): List<String>? {
        if (path.passed == 0) return emptyList()
        val (x, y) = path.stations.first() to path.stations.last()
        val between = path.stations.subList(1, path.stations.size - 1)

        fun works(via: List<String>) = pathVia(x, y, via, path.secs)?.stations == path.stations
        if (!works(between)) return null
        between.sortedByDescending(weight).firstOrNull { works(listOf(it)) }?.let { return listOf(it) }
        val pairs = between.indices.flatMap { i -> (i + 1 until between.size).map { listOf(between[i], between[it]) } }
        pairs.sortedByDescending { pair -> pair.sumOf(weight) }.firstOrNull(::works)?.let { return it }
        // More than two are hardly ever needed, so it is enough to leave out what can be left out.
        return between.sortedBy(weight).fold(between) { via, station -> (via - station).takeIf(::works) ?: via }
    }

    /** Finds the path of the hop from [x] to [y] whose trips take [hopSecs] (their median). */
    fun pathing(x: String, y: String, hopSecs: Long): HopPathing {
        direct(x, y)?.let { direct ->
            val others = candidates(x, y, limits.longestPossible(hopSecs)).filter { it.passed > 0 }
            val fitting = rank(others.filter { compare(it, hopSecs) == Fit.FITS }, hopSecs)
            return HopPathing(
                if (fitting.isEmpty()) PathOutcome.SECTION else PathOutcome.AMBIGUOUS_SECTION,
                direct,
                fitting,
            )
        }
        // Longer paths are searched only if none of these is possible, because the search for them is slow.
        val byFit = candidates(x, y, limits.longestPossible(hopSecs)).groupBy { compare(it, hopSecs) }
        val fitting = rank(byFit[Fit.FITS].orEmpty(), hopSecs)
        val possible = rank(byFit[Fit.RATHER_FAST].orEmpty() + byFit[Fit.RATHER_SLOW].orEmpty(), hopSecs)
        val ranked = fitting.ifEmpty { possible }
        if (ranked.isEmpty()) {
            val candidates = candidates(x, y)
            if (candidates.isEmpty()) return HopPathing(PathOutcome.UNCONNECTABLE, null, candidates)
            val outcome = when (candidates.map { compare(it, hopSecs) }.toSet()) {
                setOf(Fit.TOO_SLOW) -> PathOutcome.TOO_SLOW
                setOf(Fit.TOO_FAST) -> PathOutcome.TOO_FAST
                else -> PathOutcome.NO_MATCH
            }
            return HopPathing(outcome, candidates.first(), candidates)
        }
        val best = ranked.first()
        val tolerance = maxOf(AMBIGUITY_SECS, hopSecs / AMBIGUITY_DIVISOR)
        val ambiguous = ranked.any { other ->
            val equallyGood = mismatch(other, hopSecs) - mismatch(best, hopSecs) <= tolerance
            other.lines != best.lines && (fitting.isEmpty() || equallyGood)
        }
        return HopPathing(if (ambiguous) PathOutcome.AMBIGUOUS else PathOutcome.MATCHED, best, ranked)
    }

    /**
     * The path from [x] to [y], other than their own line section, that a hop taking [hopSecs] matches best: of those
     * that it fits, or else of those that are possible, or else of all paths searched; null if there is none.
     */
    fun otherPath(x: String, y: String, hopSecs: Long): NetworkPath? {
        fun others(maxSecs: Long) = candidates(x, y, maxSecs).filter { it.passed > 0 }
        val byFit = others(limits.longestPossible(hopSecs)).groupBy { compare(it, hopSecs) }
        val best = byFit[Fit.FITS]
            ?: (byFit[Fit.RATHER_FAST].orEmpty() + byFit[Fit.RATHER_SLOW].orEmpty()).ifEmpty { others(Long.MAX_VALUE) }
        return rank(best, hopSecs).firstOrNull()
    }

    /**
     * Whether a hop from [x] to [y] taking [hopSecs] is too fast or rather fast for all paths other than their own line
     * section, also if there is none.
     */
    fun isFastForOthers(x: String, y: String, hopSecs: Long): Boolean =
        candidates(x, y, limits.longestPossible(hopSecs)).all {
            it.passed == 0 || compare(it, hopSecs) in setOf(Fit.TOO_FAST, Fit.RATHER_FAST)
        }

    fun compare(path: NetworkPath, hopSecs: Long) = limits.compare(hopSecs, path.secs, path.passed)

    /** The same [path] with its travel time by this finder, if it was found for other weeks. */
    fun timed(path: NetworkPath) = NetworkPath(path.runs, path.stations, path.runs.sumOf(::secs))

    /**
     * How far the estimated time of a non-stop train on [path] is from [hopSecs]. Passing stations saves at most half
     * of the time: on paths of many short sections, the saving per station would otherwise make them very fast.
     */
    fun mismatch(path: NetworkPath, hopSecs: Long) =
        abs(maxOf(path.secs - network.passSavingSecs * path.passed, path.secs / 2) - hopSecs)

    /** The [paths], best match first. */
    private fun rank(paths: List<NetworkPath>, hopSecs: Long) = paths.sortedBy { mismatch(it, hopSecs) }

    /** The two ends of each line section along [path]. */
    fun sections(path: List<LineRun>): List<Hop> = path.flatMap { run ->
        val step = if (run.to > run.from) 1 else -1
        generateSequence(run.from) { it + step }.takeWhile { it != run.to }
            .map { hop(station(run.line, it), station(run.line, it + step)) }.toList()
    }

    companion object {
        /** Two paths are ambiguous if they match the hop equally well within this many seconds… */
        const val AMBIGUITY_SECS = 60L

        /** …or within this fraction of the hop's time (1/10). */
        const val AMBIGUITY_DIVISOR = 10L
    }
}

/** What a search must not use: the [stations] and the line section [section]. */
private class Barred(val stations: Set<String>, val section: Hop) {
    /** Whether it must not go from [from] to the next station [to]. */
    fun blocks(from: String, to: String) = to in stations || hop(from, to) == section
}

/** [runs] with neighbouring runs along the same line in the same direction merged into one. */
internal fun joinRuns(runs: List<LineRun>): List<LineRun> {
    val joined = ArrayList<LineRun>()
    for (run in runs) {
        val last = joined.lastOrNull()
        val sameDirection = last != null && last.line == run.line && last.to == run.from &&
            (last.to > last.from) == (run.to > run.from)
        if (sameDirection) joined[joined.lastIndex] = LineRun(run.line, last.from, run.to) else joined += run
    }
    return joined
}
