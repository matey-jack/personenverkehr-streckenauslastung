@file:Suppress("ktlint:standard:wrapping") // keeps inline SQL strings compact, see .editorconfig

package streckenauslastung

import java.nio.file.Path
import kotlin.math.roundToInt
import kotlin.system.exitProcess

/** A regional trip longer than this is taken for a long-distance train that is missing in [agenciesNotRegional]. */
internal const val MAX_REGIONAL_TRIP_KM = 450

/**
 * Loads the trips of the regional routes (see NetworkDerivation.md, "The regional network") with [loadTrips], except those
 * of the agencies [without].
 */
internal fun loadRegionalTrips(railDir: Path, without: Set<String> = excludedAgencies): NetworkInput {
    val railwayAgencies = sqlStrings(regionalRailwayAgencies)
    return loadTrips(railDir, """
        (r.route_type IN (${regionalRouteTypes.joinToString()})
         OR (r.route_type = $RAILWAY_ROUTE_TYPE AND r.agency_name IN ($railwayAgencies)))
        AND (coalesce(r.agency_name, '') IN (${sqlStrings(without)})) IS NOT TRUE
    """)
}

/** An error message for each trip group of [input] whose trips are longer than [maxKm], the longest first. */
internal fun overlongTrips(input: NetworkInput, maxKm: Int): List<String> =
    input.trips.groupBy { it.routeId to it.stations }
        .map { (key, trips) -> Triple(key, trips.size, tripKm(key.second, input.stations)) }
        .filter { (_, _, km) -> km > maxKm }
        .sortedByDescending { (_, _, km) -> km }
        .map { (key, trips, km) ->
            val (routeId, stations) = key
            val route = input.routes.getValue(routeId)
            val ends = listOf(stations.first(), stations.last()).joinToString(" – ") { input.stations[it]?.name ?: it }
            "${route.shortName} of ${route.agency} (route $routeId), $ends: ${km.roundToInt()} km, $trips trips"
        }

/** What makes the regional network different from others. */
private val regionalNetworkKind = NetworkKind(
    "regional",
    routeTypes = regionalRouteTypes,
    regionalRailwayAgencies = regionalRailwayAgencies,
    excludedAgencies = excludedAgencies,
    group = ::timedTripGroups,
)

/**
 * Derives the regional network from the rail data in [railDir] and writes it to [files], see [writeNetwork].
 *
 * If there are trips longer than [maxTripKm], unknown agencies with routes of the type "Railway" or mistakes in the input
 * files, it prints them as errors and returns false without writing anything.
 */
internal fun regionalNetwork(
    railDir: Path,
    files: NetworkStepFiles,
    parameters: NetworkParameters = NetworkParameters(),
    maxTripKm: Int = MAX_REGIONAL_TRIP_KM,
): Boolean {
    val input = loadRegionalTrips(railDir)
    val problems = ArrayList<String>()
    val overlong = overlongTrips(input, maxTripKm)
    if (overlong.isNotEmpty()) {
        overlong.mapTo(problems) { "ERROR: regional trips longer than $maxTripKm km: $it" }
        problems += "Add long-distance trains to agenciesNotRegional in RouteTypes.kt."
    }
    if (input.unknownRailwayAgencies.isNotEmpty()) {
        input.unknownRailwayAgencies.mapTo(problems) {
            "ERROR: unknown agency with routes of the type \"Railway\": $it"
        }
        problems += "Add them to regionalRailwayAgencies or otherRailwayAgencies in RouteTypes.kt."
    }
    return writeNetwork(regionalNetworkKind, input, gtfsMetadata(railDir), files, parameters, problems)
}

fun main(args: Array<String>) {
    val step = parseNetworkArgs("RegionalNetwork", args)
    if (!regionalNetwork(step.railDir, step.files, step.parameters)) exitProcess(1)
}
