@file:Suppress("ktlint:standard:wrapping") // keeps inline SQL strings compact, see .editorconfig

package streckenauslastung

import kotlinx.html.body
import kotlinx.html.h1
import kotlinx.html.head
import kotlinx.html.html
import kotlinx.html.lang
import kotlinx.html.meta
import kotlinx.html.p
import kotlinx.html.script
import kotlinx.html.small
import kotlinx.html.stream.createHTML
import kotlinx.html.style
import kotlinx.html.table
import kotlinx.html.tbody
import kotlinx.html.td
import kotlinx.html.th
import kotlinx.html.thead
import kotlinx.html.title
import kotlinx.html.tr
import kotlinx.html.unsafe
import java.nio.file.Files
import java.nio.file.Path

/**
 * A station as in [createRailTables]. [longDistanceRoutes] and [regionalRoutes] are the routes with a trip
 * stopping here, by [RouteType]; routes that are neither are left out. [longDistanceTripDays] counts the long-distance
 * trips stopping here, each once per day it runs.
 */
internal class RailStation(
    val id: String,
    val name: String,
    val longDistanceTripDays: Long,
    val longDistanceRoutes: List<RouteInfo>,
    val regionalRoutes: List<RouteInfo>,
)

/** The [top] stations with the most long-distance trip-days, most first. */
internal fun longDistanceStations(stations: List<RailStation>, top: Int): List<RailStation> = stations
    .filter { it.longDistanceTripDays > 0 }
    .sortedWith(compareBy({ -it.longDistanceTripDays }, { it.name }, { it.id }))
    .take(top)

/** Loads all stations where a trip running on at least one day stops, sorted by station ID. */
internal fun loadRailStations(railDir: Path): List<RailStation> {
    class Call(val stationId: String, val stationName: String, val route: RouteInfo, val tripDays: Long)

    fun p(name: String) = sqlPath(railDir.resolve("$name.parquet"))
    val calls = ArrayList<Call>()
    openDuckDb().use { db ->
        createRailTables(db, railDir)
        db.forEachRow("""
            WITH calls AS (SELECT DISTINCT station_id, trip_id FROM trip_stops)
            SELECT c.station_id, n.station_name, coalesce(r.short_name, '') AS short_name, r.route_type, r.agency_name,
                   sum(sd.num_days)::BIGINT AS trip_days
            FROM calls c
            JOIN ${p("trips")} t USING (trip_id)
            JOIN rail_routes r USING (route_id)
            JOIN service_days sd USING (service_id)
            JOIN stations n USING (station_id)
            GROUP BY c.station_id, n.station_name, r.route_id, r.short_name, r.route_type, r.agency_name
            ORDER BY c.station_id, short_name, r.route_id
        """) { rs ->
            val route = RouteInfo(rs.getString(3), routeType(rs.getInt(4), rs.getString(5)), rs.getString(5))
            calls += Call(rs.getString(1), rs.getString(2), route, rs.getLong(6))
        }
    }
    return calls.groupBy { it.stationId }.map { (id, here) ->
        val longDistance = here.filter { it.route.type.isLongDistance }
        val regional = here.filter { it.route.type.isRegional }
        val tripDays = longDistance.sumOf { it.tripDays }
        RailStation(id, here.first().stationName, tripDays, longDistance.map { it.route }, regional.map { it.route })
    }
}

/** The names of [routes] by agency, one agency per line, each name once: "DB Regio: RB1, RE2". */
private fun namesByAgency(routes: List<RouteInfo>): String = routes.groupBy { it.agency ?: "?" }.toSortedMap()
    .map { (agency, own) -> "$agency: " + own.map { it.shortName }.distinct().joinToString() }
    .joinToString("\n")

/** Renders the stations as a self-contained HTML page; its style is in `src/main/resources`. */
internal fun longDistanceStationsPage(stations: List<RailStation>): String {
    val page = createHTML().html {
        lang = "de"
        head {
            meta(charset = "utf-8")
            title("Long-distance stations")
            style { unsafe { raw(resource("long-distance_stations.css") + resource("tooltip.css")) } }
        }
        body {
            h1 { +"Long-distance stations" }
            p {
                +"The ${stations.size} stations with the most long-distance trip-days (route types "
                +"${longDistanceRouteTypes.first} to ${longDistanceRouteTypes.last}, and all trains of "
                +"${longDistanceAgencies.joinToString(" and ")}). "
                +"Hovering over a number of routes shows their names by agency."
            }
            table {
                thead {
                    tr {
                        th(classes = "number") { +"#" }
                        th { +"Station" }
                        th(classes = "number") { +"Long-distance trip-days" }
                        th(classes = "number") { +"Long-distance routes" }
                        th(classes = "number") { +"Regional routes" }
                    }
                }
                tbody {
                    stations.forEachIndexed { i, station ->
                        tr {
                            td("number") { +"${i + 1}" }
                            td("name") {
                                +"${station.name} "
                                small { +station.id }
                            }
                            td("number") { +"%,d".format(station.longDistanceTripDays) }
                            for (routes in listOf(station.longDistanceRoutes, station.regionalRoutes)) {
                                td("number routes") {
                                    if (routes.isNotEmpty()) tooltip = namesByAgency(routes)
                                    +"${routes.size}"
                                }
                            }
                        }
                    }
                }
            }
            script { unsafe { raw(resource("tooltip.js")) } }
        }
    }
    return "<!DOCTYPE html>\n$page"
}

/**
 * Data exploration (see pipeline/spec.md, "Derivation of the long-distance network"): writes an HTML page
 * of the [top] stations with the most long-distance trip-days.
 */
fun longDistanceStations(railDir: Path, outFile: Path, top: Int) {
    outFile.toAbsolutePath().parent?.let { Files.createDirectories(it) }
    val all = loadRailStations(railDir)
    val stations = longDistanceStations(all, top)
    Files.writeString(outFile, longDistanceStationsPage(stations))
    println(
        "%,d stations with long-distance trips, the top %,d -> %s"
            .format(all.count { it.longDistanceTripDays > 0 }, stations.size, outFile),
    )
    println("  %,d of them without regional routes".format(stations.count { it.regionalRoutes.isEmpty() }))
}

fun main(args: Array<String>) {
    require(args.size == 3) { "usage: LongDistanceStations <rail-parquet-dir> <out-html> <top>" }
    longDistanceStations(Path.of(args[0]), Path.of(args[1]), args[2].toInt())
}
