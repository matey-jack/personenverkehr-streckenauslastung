package streckenauslastung

import java.nio.file.Files
import java.nio.file.Path
import kotlin.math.roundToInt

/** The short-name prefixes (the part before the first digit) that regional routes usually have. */
private val usualPrefixes = setOf("RE", "RB", "MEX", "IC", "RS", "S", "A")

/**
 * Lists the routes with a regional route type, and the regional ones of the type "Railway", whose short name does not
 * have one of the [usualPrefixes], to find the ones that belong in [agenciesNotRegional] or [foreignAgencies]. It
 * includes the routes of the agencies already left out.
 *
 * Output CSV columns:
 *  - `route_short_name`, `route_type`, `agency`;
 *  - `excluded`: whether the agency is one of the [excludedAgencies];
 *  - `num_trips`, `num_trip_days`: of the whole route;
 *  - `km`, `num_stops`, `first_station`, `last_station`: of its longest trip, with the length as in [tripKm];
 *  - `route_id`.
 *
 * Rows are sorted by length, the longest first, then by route_id.
 */
fun specialRoutes(railDir: Path, outFile: Path) {
    class Row(val km: Double, val routeId: String, val excluded: Boolean, val fields: List<Any>)

    val railwayAgencies = sqlStrings(regionalRailwayAgencies)
    val hasRegionalType = "r.route_type IN (${regionalRouteTypes.joinToString()})"
    val isRegionalRailway = "r.route_type = $RAILWAY_ROUTE_TYPE AND r.agency_name IN ($railwayAgencies)"
    val input = loadTrips(railDir, "$hasRegionalType OR ($isRegionalRailway)")
    val rows = input.trips.groupBy { it.routeId }.mapNotNull { (id, trips) ->
        val route = input.routes.getValue(id)
        if (route.shortName.takeWhile { !it.isDigit() }.trim() in usualPrefixes) return@mapNotNull null
        // Of equally long trips, such as those of both directions, the first by station IDs, to be the same on every run.
        val (stations, km) = trips.map { it.stations }.distinct()
            .map { it to tripKm(it, input.stations) }
            .sortedWith(
                compareByDescending<Pair<List<String>, Double>> {
                    it.second
                }.thenBy { it.first.joinToString() },
            )
            .first()
        val ends = listOf(stations.first(), stations.last()).map { input.stations[it]?.name ?: it }
        val excluded = route.agency in excludedAgencies
        val days = trips.sumOf { it.times.days }
        val name = listOf(route.shortName, route.type.code, route.agency ?: "", excluded)
        Row(km, id, excluded, name + listOf(trips.size, days, km.roundToInt(), stations.size) + ends + id)
    }.sortedWith(compareByDescending<Row> { it.km }.thenBy { it.routeId })
    outFile.toAbsolutePath().parent?.let { Files.createDirectories(it) }
    Files.newBufferedWriter(outFile).use { out ->
        out.write(
            "route_short_name,route_type,agency,excluded,num_trips,num_trip_days,km,num_stops," +
                "first_station,last_station,route_id\n",
        )
        for (row in rows) out.write(row.fields.joinToString(",") { csvField(it.toString()) } + "\n")
    }
    println("%,d special routes, %,d of them excluded -> %s".format(rows.size, rows.count { it.excluded }, outFile))
}

fun main(args: Array<String>) {
    require(args.size == 2) { "usage: SpecialRoutes <rail-parquet-dir> <out-csv>" }
    specialRoutes(Path.of(args[0]), Path.of(args[1]))
}
