@file:Suppress("ktlint:standard:wrapping") // keeps inline SQL strings compact, see .editorconfig

package streckenauslastung

import java.nio.file.Files
import java.nio.file.Path
import java.util.Locale

/**
 * Writes the main route spans of all rail routes (see domain-model.md, "Timetable terms").
 *
 * Output CSV columns: route_id, route_name (the short name with the suffix that tells the route apart
 * from its variants), route_type, then for the route span:
 *  - `is_primary`: whether it is the primary one, which is also the first one listed;
 *  - `regular_trips`: the largest number of its trips on the same weekday in at least [REGULAR_WEEKS] weeks, 0 if
 *    it is not regular;
 *  - `share`: its share of the route's trip days (0 to 1);
 *  - `num_trip_days`;
 *  - `min_stops_between`, `median_stops_between`, `max_stops_between`: of its trips;
 *  - `min_travel_mins`, `median_travel_mins`, `max_travel_mins`: of its trips, empty if they have no times;
 *  - first_station, last_station, stations (" > "-separated station names): of its typical stop sequence.
 *
 * Rows are sorted by route_type, short name, suffix, then route_id.
 */
fun routeSpans(railDir: Path, outFile: Path) {
    outFile.toAbsolutePath().parent?.let { Files.createDirectories(it) }
    val routes = loadRoutes(railDir).routes
    Files.newBufferedWriter(outFile).use { out ->
        out.write(
            "route_id,route_name,route_type,is_primary,regular_trips,share,num_trip_days," +
                "min_stops_between,median_stops_between,max_stops_between," +
                "min_travel_mins,median_travel_mins,max_travel_mins,first_station,last_station,stations\n",
        )
        for (route in routes) {
            for ((i, span) in route.mainSpans.withIndex()) {
                val share = fraction(span.tripDays.toDouble() / route.tripDays)
                val stops = span.intermediateStops.let { listOf(it.min, it.median, it.max) }
                val secs = span.travelSecs.let { listOf(it.min, it.median, it.max) }
                val mins = secs.map { it?.let(::roundedMinutes) }
                val stations = listOf(span.firstStation, span.lastStation, span.stationNames.joinToString(" > "))
                val about =
                    listOf(route.id, route.name, route.type.code, i == 0, span.regularTrips, share, span.tripDays)
                val row = about + stops + mins + stations
                out.write(row.joinToString(",") { csvField(it?.toString() ?: "") } + "\n")
            }
        }
    }
    val withSeveral = routes.count { it.mainSpans.size > 1 }
    val irregular = routes.count { !it.mainSpans.first().isRegular }
    println(
        "%,d routes, %,d of them with several main route spans, %,d without a regular route span -> %s"
            .format(routes.size, withSeveral, irregular, outFile),
    )
}

private fun roundedMinutes(secs: Long) = (secs + 30) / 60

internal fun fraction(value: Double) = "%.2f".format(Locale.ROOT, value)

fun main(args: Array<String>) {
    require(args.size == 2) { "usage: RouteSpans <rail-parquet-dir> <out-csv>" }
    routeSpans(Path.of(args[0]), Path.of(args[1]))
}
