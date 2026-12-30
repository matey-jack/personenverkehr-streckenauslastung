package streckenauslastung

import java.nio.file.Files
import java.nio.file.Path
import java.time.LocalDate
import kotlin.math.roundToInt

internal const val LONG_DISTANCE_SECTIONS_FILE = "long-distance_sections.csv"
internal const val LONG_DISTANCE_HOPS_FILE = "long-distance_hops.csv"
internal const val NEW_PARALLEL_SECTIONS_FILE = "long-distance_new_parallel_sections.csv"

private const val SECTIONS_HEADER = "from_id,from_name,to_id,to_name,km,minutes,fast_minutes,trip_days,dates," +
    "first_date,last_date,new_parallel,regional_outcome,regional_minutes,regional_passed"
private const val HOPS_HEADER =
    "from_id,from_name,to_id,to_name,km,hop_trip_days,trip_days,min_minutes,max_minutes,outcomes,path_minutes,path"
private const val NEW_PARALLEL_HEADER = "from_id,from_name,to_id,to_name,km,first_date,last_date," +
    "minutes,fast_minutes,trip_days,direct_line_trip_days,direct_line_minutes,routes," +
    "chain,chain_minutes,chain_trip_days,chain_routes,saved_minutes,stops_between,fit_of_all_trips,direct_line_fit," +
    "direct_line_dates,direct_line_first_date,direct_line_last_date,same_weeks_chain_minutes"

/** The outcomes that mean that no path explains the travel time of a hop. */
private val unexplained =
    setOf(PathOutcome.TOO_FAST, PathOutcome.TOO_SLOW, PathOutcome.NO_MATCH, PathOutcome.UNCONNECTABLE)

/** Whether the station [id] is in Germany, by its ID. Basel Bad Bf and the border points like "Kehl(Gr)" are not. */
private fun isGerman(id: String) = id.startsWith("de:")

private fun isGerman(hop: Hop) = isGerman(hop.a) && isGerman(hop.b)

/** The [input] with only the dates in [period], and without the trips that don't run then. */
internal fun during(input: NetworkInput, period: ClosedRange<LocalDate>): NetworkInput {
    val trips = input.trips.mapNotNull { trip ->
        val dates = trip.dates.filter { it in period }
        trip.on(dates).takeIf { dates.isNotEmpty() }
    }
    val used = trips.map { it.routeId }.toSet()
    return NetworkInput(trips, input.routes.filterKeys { it in used }, input.stations, input.untimed)
}

/**
 * The network derived from the trips of [input] by the rules of the regional network, without manual decisions, and with
 * the trips compared week by week if [byWeek] is set.
 */
private class Trial(val input: NetworkInput, private val minDates: Int, byWeek: Boolean) {
    val limits = SavingLimits()
    private val groups = if (byWeek) weeklyTripGroups(input.trips) else timedTripGroups(input.trips)
    val byHop = groupsByHop(groups)
    val network = derive(emptySet())
    val finder = finder(network)

    fun name(id: String) = input.stations[id]?.name ?: id

    /** The network without line sections for the hops [without]. */
    fun derive(without: Set<Hop>) =
        deriveNetwork(groups, minDates, ::name, limits, without.associateWith { Decision.NO_SECTION })

    fun finder(network: Network) = PathFinder(network, limits, DEFAULT_PATH_CANDIDATES)

    /** The number of trips with [hop] on each date. */
    fun tripsOn(hop: Hop): Map<LocalDate, Int> {
        val tripsOn = sortedMapOf<LocalDate, Int>()
        for (group in byHop.getValue(hop)) {
            for ((date, trips) in group.tripsOn) tripsOn.merge(date, trips, Int::plus)
        }
        return tripsOn
    }

    /** What [finder] finds for [hop] in each trip group, with the travel times there. */
    fun pathings(hop: Hop, finder: PathFinder): List<Pair<HopPathing, TravelTimes>> = byHop.getValue(hop).map { group ->
        val times = group.hopTimes.getValue(hop)
        finder.forWeek(group.week).pathing(hop.a, hop.b, times.median()) to times
    }

    /** The trip days of the hops within Germany by outcome. */
    fun germanOutcomes(finder: PathFinder): Map<PathOutcome, Long> {
        val days = sortedMapOf<PathOutcome, Long>()
        for (hop in byHop.keys.filter(::isGerman)) {
            for ((found, times) in pathings(hop, finder)) days.merge(found.outcome, times.tripDays, Long::plus)
        }
        return days
    }

    /** The short names of the routes with the given [tripDays], each with the sum of them, those with the most first. */
    fun routes(tripDays: Map<String, Long>): String {
        val byName = tripDays.entries.groupBy({ input.routes.getValue(it.key).shortName }, { it.value })
        return byName.mapValues { it.value.sum() }.entries
            .sortedWith(compareBy({ -it.value }, { it.key }))
            .joinToString("; ") { (name, days) -> "$name: $days" }
    }

    /** The first fields of a row about [hop]: its ends and their distance. */
    fun ends(hop: Hop): List<Any> =
        listOf(hop.a, name(hop.a), hop.b, name(hop.b), tripKm(listOf(hop.a, hop.b), input.stations).roundToInt())
}

private fun wholeMinutes(secs: Long) = (secs / 60.0).roundToInt()

private fun csv(header: String, rows: List<List<Any>>) = buildString {
    appendLine(header)
    for (row in rows) appendLine(row.joinToString(",") { csvField(it.toString()) })
}

/**
 * The rows of the report on abstract line sections: how a train running along one fits the [regional] network. The
 * section is too fast for all paths there if it is a line that no regional train uses.
 */
private fun sectionRows(trial: Trial, regional: Trial): List<List<Any>> {
    val sections = trial.network.sections.entries.filter { (hop, _) -> isGerman(hop.a) || isGerman(hop.b) }
    return sections.sortedWith(compareBy({ -it.value.tripDays }, { it.key.a }, { it.key.b })).map { (hop, times) ->
        val dates = trial.tripsOn(hop).keys
        val inRegional = hop.a in regional.network.degree && hop.b in regional.network.degree
        val found = if (inRegional) regional.finder.pathing(hop.a, hop.b, times.median()) else null
        trial.ends(hop) + listOf(
            wholeMinutes(times.median()),
            wholeMinutes(times.quantile(0.1)),
            times.tripDays,
            dates.size,
            dates.min(),
            dates.max(),
            hop in trial.network.newParallel,
            found?.outcome ?: "NO_STATION",
            found?.path?.let { wholeMinutes(it.secs) } ?: "",
            found?.path?.passed ?: "",
        )
    }
}

/** The rows of the report on the hops that are no line sections, one per path that some of their trips take. */
private fun hopRows(trial: Trial): List<List<Any>> {
    val network = trial.network
    val hops = trial.byHop.keys.filter { (isGerman(it.a) || isGerman(it.b)) && it !in network.sections }
    val sorted = hops.sortedWith(compareBy({ -network.hops.getValue(it).tripDays }, { it.a }, { it.b }))
    return sorted.flatMap { hop ->
        val byPath = trial.pathings(hop, trial.finder).groupBy { (found, _) -> found.path?.stations }
        byPath.entries.sortedByDescending { (_, same) -> same.sumOf { it.second.tripDays } }.map { (stations, same) ->
            val medians = same.map { (_, times) -> wholeMinutes(times.median()) }
            trial.ends(hop) + listOf(
                network.hops.getValue(hop).tripDays,
                same.sumOf { it.second.tripDays },
                medians.min(),
                medians.max(),
                same.map { it.first.outcome }.distinct().sorted().joinToString(" "),
                same.first().first.path?.let { wholeMinutes(it.secs) } ?: "",
                stations?.joinToString(PATH_SEPARATOR, transform = trial::name) ?: "",
            )
        }
    }
}

/**
 * The rows of the report on the new parallel sections, one per hop chain filling them, those with the most
 * trip days first.
 */
private fun newParallelRows(trial: Trial): List<List<Any>> {
    val network = trial.network
    val newParallel = network.sections.filterKeys { it in network.newParallel }.entries
    return newParallel.sortedWith(
        compareBy({
            -it.value.tripDays
        }, { it.key.a }, { it.key.b }),
    ).flatMap { (hop, times) ->
        val chains = network.chains.filling(hop)
        val groups = trial.byHop.getValue(hop)

        fun fit(secs: Long, chain: List<String>, chainSecs: Long) =
            trial.limits.compare(secs, chainSecs, chain.size - 2)
        val tooFast = groups.filter { group ->
            val secs = group.hopTimes.getValue(hop).median()
            chains.all { (stations, chain) -> fit(secs, stations, chain.secsIn(group.week)) == Fit.TOO_FAST }
        }
        val directLine = routeTimes(hop, tooFast).all
        val directDates = tooFast.flatMap { it.tripsOn.keys }.toSortedSet()
        val directWeeks = tooFast.map { it.week }.distinct()
        val dates = trial.tripsOn(hop).keys
        chains.entries.sortedByDescending { it.value.all.all.tripDays }.map { (stations, ofChain) ->
            val chain = ofChain.all
            val inSameWeeks = TravelTimes().also { all -> directWeeks.mapNotNull(ofChain::inWeek).forEach(all::add) }
            val sameWeeksSecs = if (inSameWeeks.tripDays > 0) inSameWeeks.median() else null
            trial.ends(hop) + listOf(
                dates.min(),
                dates.max(),
                wholeMinutes(times.median()),
                wholeMinutes(times.quantile(0.1)),
                times.tripDays,
                directLine.tripDays,
                wholeMinutes(directLine.median()),
                trial.routes(routeTimes(hop, groups).tripDaysOfRoutes),
                stations.joinToString(PATH_SEPARATOR, transform = trial::name),
                wholeMinutes(chain.all.median()),
                chain.all.tripDays,
                trial.routes(chain.tripDaysOfRoutes),
                wholeMinutes(chain.all.median() - times.median()),
                stations.size - 2,
                fit(times.median(), stations, chain.all.median()),
                fit(directLine.median(), stations, sameWeeksSecs ?: chain.all.median()),
                directDates.size,
                directDates.first(),
                directDates.last(),
                sameWeeksSecs?.let(::wholeMinutes) ?: "",
            )
        }
    }
}

/** Prints how the hops are narrowed down to the abstract line sections, and to those that are compared. */
private fun printHops(trial: Trial, regional: Trial) {
    val network = trial.network
    val steps = listOf<Pair<String, (Hop) -> Boolean>>(
        "hops" to { true },
        "left out by the 10-date rule" to { it in network.leftOut },
        "remaining" to { it !in network.leftOut },
        "  elementary line sections" to { it in network.elementary },
        "  filled by a hop chain" to { it !in network.leftOut && it !in network.elementary },
        "    new parallel sections" to { it in network.newParallel },
        "    no line section" to { it !in network.leftOut && it !in network.sections },
        "      of them doubtful" to { it !in network.leftOut && it !in network.sections && it in network.doubts.keys },
        "remaining, both ends in the regional network" to { hop ->
            hop !in network.leftOut && listOf(hop.a, hop.b).all { it in regional.network.degree }
        },
        "  line section" to { hop ->
            hop in network.sections && listOf(hop.a, hop.b).all { it in regional.network.degree }
        },
    )
    println("%-46s %8s %8s %8s %8s".format("", "all", "Germany", "border", "abroad"))
    for ((label, matches) in steps) {
        val hops = network.hops.keys.filter(matches)
        val german = hops.count(::isGerman)
        val abroad = hops.count { !isGerman(it.a) && !isGerman(it.b) }
        println("%-46s %,8d %,8d %,8d %,8d".format(label, hops.size, german, hops.size - german - abroad, abroad))
    }
}

/** Prints how many line sections stricter rules than the 10-date rule leave, and how many trips then have no path. */
private fun printRules(trial: Trial) {
    /** At least [trips] trips each on at least three dates of each month in the data. */
    fun monthly(trips: Int): (Map<LocalDate, Int>) -> Boolean {
        val months = trial.input.trips.flatMap { trip -> trip.dates.map { it.month } }.toSet()
        return { on -> months.all { month -> on.count { it.key.month == month && it.value >= trips } >= 3 } }
    }
    val rules = mapOf<String, (Map<LocalDate, Int>) -> Boolean>(
        "as derived" to { true },
        "20 dates" to { it.size >= 20 },
        "regular" to { regularTrips(it) > 0 },
        "1 trip on 3 dates per month" to monthly(1),
        "2 trips on 3 dates per month" to monthly(2),
        "6 trips on 3 dates per month" to monthly(6),
    )
    println("line sections within Germany by rule, and trip days of hops that no path explains then:")
    for ((label, rule) in rules) {
        val network = trial.derive(trial.network.sections.keys.filterTo(HashSet()) { !rule(trial.tripsOn(it)) })
        val outcomes = trial.germanOutcomes(trial.finder(network))
        val lost = outcomes.filterKeys { it in unexplained }.values.sum()
        val sections = network.sections.keys.count(::isGerman)
        println("  %-30s %,5d sections, %,8d of %,d".format(label, sections, lost, outcomes.values.sum()))
    }
}

/** Prints how the hops that [trial] and [regional] have in common are decided in each of them. */
private fun printCommonHops(trial: Trial, regional: Trial) {
    val common = trial.network.hops.keys.filter { it in regional.network.hops }
    val (abstract, others) = common.partition { it in trial.network.sections }
    val both = abstract.count { it in regional.network.sections }
    println(
        "%,d hops in both networks: line section in both %,d, only long-distance %,d, only regional %,d".format(
            common.size,
            both,
            abstract.size - both,
            others.count { it in regional.network.sections },
        ),
    )
}

/**
 * Tries out the network derivation of the regional network on the long-distance trips (see LongDistanceNetwork.md, "The
 * abstract network"), and compares the result with the regional network. Only the hops with an end in Germany are
 * reported. [period] restricts the trips of both networks to some dates. [byWeek] is whether the long-distance trips are
 * compared week by week (see NetworkDerivation.md, "Comparing week by week").
 *
 * All files in [reportsDir] start with the ends of a hop and their distance as the crow flies. The other columns of
 * [LONG_DISTANCE_SECTIONS_FILE], one row per abstract line section:
 *  - `minutes`, `fast_minutes`: the median travel time, and the one that a tenth of the trip days doesn't exceed;
 *  - `trip_days`, `dates`, `first_date`, `last_date`: when it is used;
 *  - `new_parallel`: whether it is a new parallel section. If not, it is an elementary line section;
 *  - `regional_outcome`, `regional_minutes`, `regional_passed`: the [PathOutcome] of the section in the regional network,
 *    with the time and number of stations passed of the path; NO_STATION if one of its ends is not in there.
 *
 * Those of [LONG_DISTANCE_HOPS_FILE], one row per hop without a line section and path that some of its trips take:
 *  - `hop_trip_days`, `trip_days`: those of the hop and of the trips with this path;
 *  - `min_minutes`, `max_minutes`: the range of the medians of their trip groups;
 *  - `outcomes`: how the path was found, see [PathOutcome];
 *  - `path_minutes`, `path`: the time of the path and its stations.
 *
 * Those of [NEW_PARALLEL_SECTIONS_FILE], one row per new parallel section and hop chain filling its hop, also abroad:
 *  - `first_date` to `trip_days`: as above, of the direct trips;
 *  - `direct_line_trip_days`, `direct_line_minutes`: the trip days and median travel time of only the trip groups too
 *    fast for all hop chains, which make it a line section;
 *  - `routes`: the short names of the routes of the direct trips, each with its trip days;
 *  - `chain`, `chain_minutes`, `chain_trip_days`, `chain_routes`: the same for the trips that stop in between;
 *  - `saved_minutes`, `stops_between`: the saving of the median direct trip, and the number of stations it is spread over;
 *  - `fit_of_all_trips`, `direct_line_fit`: the [Fit] of `minutes` and that of `direct_line_minutes`. The first can be
 *    FITS although there is a line section, if other direct trips are slower. The second is about the time of the hop
 *    chain in `same_weeks_chain_minutes`, if there is one;
 *  - `direct_line_dates`, `direct_line_first_date`, `direct_line_last_date`: the dates of the trips that make it a line
 *    section;
 *  - `same_weeks_chain_minutes`: the median travel time of the hop chain in the weeks of these trips, empty if it has no
 *    trips then.
 */
fun longDistanceSections(
    railDir: Path,
    reportsDir: Path,
    minDates: Int = DEFAULT_MIN_DATES,
    period: ClosedRange<LocalDate> = LocalDate.MIN..LocalDate.MAX,
    byWeek: Boolean = true,
) {
    val trial = Trial(during(loadLongDistanceTrips(railDir), period), minDates, byWeek)
    val regional = Trial(during(loadRegionalTrips(railDir), period), minDates, byWeek = false)
    val sections = sectionRows(trial, regional)
    val hops = hopRows(trial)
    Files.createDirectories(reportsDir)
    Files.writeString(reportsDir.resolve(LONG_DISTANCE_SECTIONS_FILE), csv(SECTIONS_HEADER, sections))
    Files.writeString(reportsDir.resolve(LONG_DISTANCE_HOPS_FILE), csv(HOPS_HEADER, hops))

    val newParallel = newParallelRows(trial)
    Files.writeString(reportsDir.resolve(NEW_PARALLEL_SECTIONS_FILE), csv(NEW_PARALLEL_HEADER, newParallel))

    val trips = trial.input.trips
    val abroad = trips.filter { trip -> trip.stations.none(::isGerman) }
    println(
        "%,d long-distance trip days, %,d of them entirely abroad"
            .format(trips.sumOf { it.times.days }, abroad.sumOf { it.times.days }),
    )
    val all = trial.network.sections.keys
    printHops(trial, regional)
    println("trip days of the hops within Germany by how their path was found:")
    for ((outcome, days) in trial.germanOutcomes(trial.finder)) println("  %,8d %s".format(days, outcome.text))
    printRules(trial)
    printCommonHops(trial, regional)
    println("paths in the regional network, within Germany:")
    val present = trial.byHop.keys.filter { hop ->
        isGerman(hop) && hop !in trial.network.leftOut && listOf(hop.a, hop.b).all { it in regional.network.degree }
    }
    for ((label, some) in listOf("abstract line sections" to present.filter { it in all }, "all hops" to present)) {
        val outcomes = some.groupingBy { hop ->
            regional.finder.pathing(hop.a, hop.b, trial.network.hops.getValue(hop).median()).outcome
        }.eachCount().toSortedMap()
        println("  $label: ${some.size}, $outcomes")
    }
    println("%,d rows -> %s".format(sections.size, reportsDir.resolve(LONG_DISTANCE_SECTIONS_FILE)))
    println("%,d rows -> %s".format(hops.size, reportsDir.resolve(LONG_DISTANCE_HOPS_FILE)))
    println("%,d rows -> %s".format(newParallel.size, reportsDir.resolve(NEW_PARALLEL_SECTIONS_FILE)))
}

fun main(args: Array<String>) {
    require(args.size == 6) {
        "usage: LongDistanceSections <rail-parquet-dir> <reports-dir> <min-dates> <first-date> <last-date> <by-week>"
    }
    // The two dates and their minimum number are empty if not given.
    longDistanceSections(
        Path.of(args[0]),
        Path.of(args[1]),
        if (args[2].isEmpty()) DEFAULT_MIN_DATES else args[2].toInt(),
        date(args[3], LocalDate.MIN)..date(args[4], LocalDate.MAX),
        args[5].toBooleanStrict(),
    )
}

private fun date(text: String, default: LocalDate) = if (text.isEmpty()) default else LocalDate.parse(text)
