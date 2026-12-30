package streckenauslastung

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import java.nio.file.Files
import java.nio.file.Path

/** The default number of dates on which the trips with a hop must run for the 10-date rule. */
internal const val DEFAULT_MIN_DATES = 10

/** The default number of paths searched per hop. */
internal const val DEFAULT_PATH_CANDIDATES = 5

/**
 * What tells the networks apart that are derived in the same way: the [label] of their trips in the summary, which routes
 * they have (see [NetworkSource]), and how the trips are put into trip groups by [group]: those of all weeks together or
 * week by week (see NetworkDerivation.md, "Comparing week by week").
 */
internal class NetworkKind(
    val label: String,
    val routeTypes: List<Int>,
    val regionalRailwayAgencies: Set<String> = emptySet(),
    val longDistanceAgencies: Set<String> = emptySet(),
    val excludedAgencies: Set<String> = emptySet(),
    val group: (List<LoadedTrip>) -> List<TimedTripGroup>,
)

/**
 * The files that a network step writes: the [network] (see [NetworkFile]), the [routes] on it (see [RoutesFile]) and the
 * warnings about both, as three files in [reportsDir]: [SECTION_DOUBTS_FILE] (see [sectionDoubtsCsv]),
 * [PATHING_DOUBTS_FILE] (see [pathingDoubtsCsv]) and [ODDITIES_FILE] (see [warningsCsv]). [sectionDecisions] and
 * [pathingDecisions] are the manual input files, which don't have to exist.
 */
internal class NetworkStepFiles(
    val network: Path,
    val routes: Path,
    val reportsDir: Path,
    val sectionDecisions: Path? = null,
    val pathingDecisions: Path? = null,
)

/** The parameters of a network step; [pathCandidates] is the number of paths searched per hop. */
internal class NetworkParameters(
    val limits: SavingLimits = SavingLimits(),
    val minDates: Int = DEFAULT_MIN_DATES,
    val pathCandidates: Int = DEFAULT_PATH_CANDIDATES,
)

/**
 * Derives the network of this [kind] from the trips of [input] and writes it to [files]. [gtfs] describes the GTFS data
 * set (see [gtfsMetadata]).
 *
 * If there are any [problems] with the input or mistakes in the manual input files, it prints them and returns false
 * without writing anything.
 */
internal fun writeNetwork(
    kind: NetworkKind,
    input: NetworkInput,
    gtfs: JsonObject?,
    files: NetworkStepFiles,
    parameters: NetworkParameters,
    problems: List<String> = emptyList(),
): Boolean {
    val limits = parameters.limits
    val manual = readLineSectionDecisions(files.sectionDecisions, input.stations)
    val manualPathing = readPathingDecisions(files.pathingDecisions, input.stations)
    val inputErrors = manual.errors.map { "${files.sectionDecisions}, $it" } +
        manualPathing.errors.map { "${files.pathingDecisions}, $it" }
    if (problems.isNotEmpty() || inputErrors.isNotEmpty()) {
        for (problem in problems) System.err.println(problem)
        for (error in inputErrors) System.err.println("ERROR: $error")
        System.err.println("Nothing written.")
        return false
    }
    for (f in listOf(files.network, files.routes)) f.toAbsolutePath().parent?.let { Files.createDirectories(it) }
    Files.createDirectories(files.reportsDir)
    val decisions = manual.decisions.mapValues { it.value.decision }
    val allGroups = kind.group(input.trips)
    val used = withoutIgnored(input, decisions)
    val groups = kind.group(used.trips)

    fun name(id: String) = input.stations[id]?.name ?: id
    val network = deriveNetwork(groups, parameters.minDates, ::name, limits, decisions)
    val finder = PathFinder(network, limits, parameters.pathCandidates)
    val source = NetworkSource(
        gtfs,
        kind.routeTypes,
        kind.regionalRailwayAgencies.toList(),
        kind.excludedAgencies.toList(),
        parameters.minDates,
        limits,
        kind.longDistanceAgencies.toList(),
    )
    val networkRoutes = deriveRoutes(used, groups, network, finder, manualPathing.decisions)
    val sectionRows = sectionRows(input, allGroups, manual.decisions, network, networkRoutes, finder, limits)
    val warnings = (network.warnings + networkRoutes.warnings)
        .sortedWith(compareBy<NetworkWarning> { it.kind }.thenBy(stationOrder(::name)) { it.stations })
    val pathingRows = pathingRows(used, groups, networkRoutes.paths, finder)
    val json = Json { encodeDefaults = true }
    Files.writeString(files.network, json.encodeToString(networkFile(network, input.stations, source)) + "\n")
    val routesSource = RoutesSource(parameters.pathCandidates, network.passSavingSecs)
    val ids = nodeIds(network, input.stations)
    Files.writeString(files.routes, Json.encodeToString(routesFile(networkRoutes, ids, routesSource)) + "\n")
    Files.writeString(files.reportsDir.resolve(SECTION_DOUBTS_FILE), sectionDoubtsCsv(sectionRows))
    Files.writeString(files.reportsDir.resolve(PATHING_DOUBTS_FILE), pathingDoubtsCsv(pathingRows, ::name))
    Files.writeString(files.reportsDir.resolve(ODDITIES_FILE), warningsCsv(warnings, ::name))

    val routes = used.trips.map { it.routeId }.toSet()
    println("%,d %s trips left out for missing times".format(input.untimed, kind.label))
    println("%,d %s trips left out by manual decisions".format(input.trips.size - used.trips.size, kind.label))
    println(
        "%,d %s trips in %,d trip groups of %,d routes; the 10-date rule leaves out %,d of %,d hops"
            .format(used.trips.size, kind.label, groups.size, routes.size, network.leftOut.size, network.hops.size),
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
    println("%,d lines -> %s".format(network.lines.size, files.network))
    println("%d s saved per station passed without stopping".format(network.passSavingSecs))
    println("hops of trip groups and main route spans by how their path was found:")
    for (outcome in PathOutcome.entries) {
        println("  %,6d %s".format(networkRoutes.outcomes[outcome] ?: 0, outcome.text))
    }
    val nodes = ids.toSet()
    val summary = "%,d routes, %,d main route spans (%,d without a path), " +
        "%,d %s hub stations (%,d of them no node)"
    println(
        "$summary -> %s".format(
            networkRoutes.routes.size,
            networkRoutes.spans.size,
            networkRoutes.spans.count { it.path == null },
            networkRoutes.hubs.size,
            kind.label,
            networkRoutes.hubs.count { it.stationId !in nodes },
            files.routes,
        ),
    )

    fun printKinds(kinds: List<WarningKind>) {
        for ((kind, number) in kinds.groupingBy { it }.eachCount().toSortedMap()) {
            println("  %,6d %s: %s".format(number, kind.label, kind.text))
        }
    }
    println("%,d hops -> %s".format(sectionRows.size, files.reportsDir.resolve(SECTION_DOUBTS_FILE)))
    printKinds(sectionRows.flatMap { it.reasons })
    val cases = pathingRows.distinctBy { it.case }
    println(
        "%,d pairs of hop and route, %,d paths -> %s"
            .format(cases.size, pathingRows.size, files.reportsDir.resolve(PATHING_DOUBTS_FILE)),
    )
    printKinds(cases.flatMap { it.case.reasons })
    println("%,d warnings -> %s".format(warnings.size, files.reportsDir.resolve(ODDITIES_FILE)))
    printKinds(warnings.map { it.kind })
    return true
}

/** The arguments of a network step. */
internal class NetworkArgs(val railDir: Path, val files: NetworkStepFiles, val parameters: NetworkParameters)

/** Reads the arguments [args] of the network step in [program]. The last three are empty if not given. */
internal fun parseNetworkArgs(program: String, args: Array<String>): NetworkArgs {
    require(args.size == 9) {
        "usage: $program <rail-parquet-dir> <out-json> <routes-json> <reports-dir> <line-section-decisions-csv> " +
            "<pathing-decisions-csv> <limits> <min-dates> <path-candidates>"
    }
    val (network, routes, reports) = args.slice(1..3).map { Path.of(it) }
    return NetworkArgs(
        Path.of(args[0]),
        NetworkStepFiles(network, routes, reports, Path.of(args[4]), Path.of(args[5])),
        NetworkParameters(
            SavingLimits.parse(args[6]),
            if (args[7].isEmpty()) DEFAULT_MIN_DATES else args[7].toInt(),
            if (args[8].isEmpty()) DEFAULT_PATH_CANDIDATES else args[8].toInt(),
        ),
    )
}
