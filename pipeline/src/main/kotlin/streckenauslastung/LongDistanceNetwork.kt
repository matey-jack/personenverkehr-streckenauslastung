@file:Suppress("ktlint:standard:wrapping") // keeps inline SQL strings compact, see .editorconfig

package streckenauslastung

import java.nio.file.Path
import kotlin.system.exitProcess

/** Loads the trips of the long-distance routes (see [RouteType.isLongDistance]) with [loadTrips]. */
internal fun loadLongDistanceTrips(railDir: Path): NetworkInput = loadTrips(railDir, """
    r.route_type IN (${longDistanceRouteTypes.joinToString()})
    OR r.agency_name IN (${sqlStrings(longDistanceAgencies)})
""")

/** What makes the long-distance network different from others: its trips are compared week by week. */
private val longDistanceNetworkKind = NetworkKind(
    "long-distance",
    routeTypes = longDistanceRouteTypes.toList(),
    longDistanceAgencies = longDistanceAgencies,
    group = ::weeklyTripGroups,
)

/**
 * Derives the abstract network of the long-distance trains (see LongDistanceNetwork.md, "The abstract network") from the
 * rail data in [railDir] and writes it to [files], see [writeNetwork].
 *
 * If there are mistakes in the input files, it prints them as errors and returns false without writing anything.
 */
internal fun longDistanceNetwork(
    railDir: Path,
    files: NetworkStepFiles,
    parameters: NetworkParameters = NetworkParameters(),
): Boolean =
    writeNetwork(longDistanceNetworkKind, loadLongDistanceTrips(railDir), gtfsMetadata(railDir), files, parameters)

fun main(args: Array<String>) {
    val step = parseNetworkArgs("LongDistanceNetwork", args)
    if (!longDistanceNetwork(step.railDir, step.files, step.parameters)) exitProcess(1)
}
