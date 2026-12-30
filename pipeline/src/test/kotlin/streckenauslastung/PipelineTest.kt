package streckenauslastung

import kotlinx.serialization.json.Json
import org.junit.jupiter.api.io.TempDir
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardCopyOption
import java.time.LocalDate
import kotlin.io.path.exists
import kotlin.io.path.listDirectoryEntries
import kotlin.io.path.name
import kotlin.io.path.readLines
import kotlin.io.path.readText
import kotlin.io.path.toPath
import kotlin.io.path.writeText
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class PipelineTest {
    private val gtfs: Path = javaClass.getResource("/mini_gtfs/routes.txt")!!.toURI().toPath().parent

    @Test
    fun `filterRail keeps only rail data and computes seconds past midnight`(@TempDir tmp: Path) {
        filterRail(gtfs, tmp)
        openDuckDb().use { db ->
            fun count(table: String) = db.queryLong("SELECT count(*) FROM ${sqlPath(tmp.resolve("$table.parquet"))}")
            assertEquals(1, count("routes"))
            assertEquals(3, count("trips"))
            assertEquals(8, count("stop_times"))
            assertEquals(5, count("stops")) // A, A:1, A:2, B, C – not the bus stop X
            assertEquals(1, count("calendar"))
            assertEquals(1, count("calendar_dates"))
            assertEquals(1, count("agency"))
            val st = sqlPath(tmp.resolve("stop_times.parquet"))
            assertEquals(
                24 * 3600L + 600,
                db.queryLong("SELECT arrival_secs FROM $st WHERE trip_id = 'T1' AND stop_sequence = 3"),
            )
        }
    }

    @Test
    fun `tripGroups groups trips by station sequence`(@TempDir tmp: Path) {
        filterRail(gtfs, tmp.resolve("rail"))
        val out = tmp.resolve("trip_groups.csv")
        val top = tmp.resolve("trip_groups_top.csv")
        tripGroups(tmp.resolve("rail"), out, top)
        val lines = out.readLines()
        assertEquals(
            "route_id,route_short_name,route_type,group_no,num_stops,num_trips,first_station,last_station,stations",
            lines[0],
        )
        // T1 and T2 use different platforms at Aheim but form one group; T3 runs the other way.
        assertEquals("R1,RE1,106,1,3,2,Aheim Hbf,Cstadt,Aheim Hbf > Bdorf > Cstadt", lines[1])
        assertEquals("R1,RE1,106,2,2,1,Cstadt,Aheim Hbf,Cstadt > Aheim Hbf", lines[2])
        assertEquals(3, lines.size)
        assertEquals(
            listOf(
                "route_id,route_short_name,route_type,num_stops,num_trips,first_station,last_station,stations",
                "R1,RE1,106,3,2,Aheim Hbf,Cstadt,Aheim Hbf > Bdorf > Cstadt",
            ),
            top.readLines(),
        )
    }

    @Test
    fun `routeSpans finds the most frequent pair of ends`(@TempDir tmp: Path) {
        filterRail(gtfs, tmp.resolve("rail"))
        val out = tmp.resolve("route_spans.csv")
        routeSpans(tmp.resolve("rail"), out)
        // All three trips run between Aheim and Cstadt; the one back to Aheim skips Bdorf.
        assertEquals(
            listOf(
                "route_id,route_name,route_type,is_primary,regular_trips,share,num_trip_days," +
                    "min_stops_between,median_stops_between,max_stops_between," +
                    "min_travel_mins,median_travel_mins,max_travel_mins,first_station,last_station,stations",
                "R1,RE1,106,true,3,1.00,867,0,1,1,20,20,20,Aheim Hbf,Cstadt,Aheim Hbf > Bdorf > Cstadt",
            ),
            out.readLines(),
        )
    }

    @Test
    fun `Route finds the main route spans`() {
        val names = mapOf("A" to "Zell", "B" to "Bdorf", "C" to "Cstadt", "D" to "Dorf", "X" to "Xheim")
        val route = Route(
            "R",
            "RE6a",
            RouteType(106),
            listOf(
                group("AXC", 50, weeks(7, trips = 5), 1200L to 30L, 1500L to 20L),
                group("CBA", 10, weeks(5, trips = 3), 1000L to 10L),
                // Counts for the typical stop sequence of A–C, which makes it C > B > A, not C > X > A.
                group("ABCD", 45, weeks(5, trips = 8)),
                // Has too few regular trips.
                group("BCD", 50, weeks(7, trips = 7)),
            ),
            names,
        )
        val (a, b) = route.mainSpans.also { assertEquals(2, it.size) }
        // The primary one starts at the end with the alphabetically earlier name, and the other one runs the same way.
        assertEquals(listOf("C", "B", "A"), a.stationIds)
        assertEquals(listOf("D", "C", "B", "A"), b.stationIds)
        assertEquals(listOf(60L, 45L), listOf(a.tripDays, b.tripDays))
        assertEquals(listOf(8, 8), listOf(a.regularTrips, b.regularTrips))
        assertEquals(listOf(1L, 1L, 1L), a.intermediateStops.let { listOf(it.min, it.median, it.max) })
        assertEquals(listOf(1000L, 1200L, 1500L), a.travelSecs.let { listOf(it.min, it.median, it.max) })
        assertEquals(listOf(null, null, null), b.travelSecs.let { listOf(it.min, it.median, it.max) })
    }

    @Test
    fun `the main route spans of a route have a consistent direction`() {
        val daily = weeks(7, trips = 8)
        fun directions(vararg groups: TripGroup) =
            route("R", "RE1", *groups).mainSpans.map { it.stationIds.joinToString("") }

        // Alphabetically, the second one would be B > C > D.
        assertEquals(listOf("ADCB", "DCB"), directions(group("ADCB", 90, daily), group("BCD", 50, daily)))
        // The last one is only linked to the first one by way of the second one.
        assertEquals(
            listOf("AZY", "ZYCB", "CB"),
            directions(group("AZY", 90, daily), group("BCYZ", 50, daily), group("BC", 40, daily)),
        )
        // Without a common station, only a rare longer trip tells the direction.
        val apart = arrayOf(group("AD", 90, daily), group("BC", 50, daily))
        assertEquals(listOf("AD", "BC"), directions(*apart))
        assertEquals(listOf("AD", "CB"), directions(*apart, group("ADCB", 1, weeks(1, trips = 1))))
        // One common station doesn't tell the direction, so both are in alphabetical order.
        assertEquals(listOf("AC", "BC"), directions(group("AC", 90, daily), group("CB", 50, daily)))
        // Route spans linked to each other, but not to the primary one, are consistent among themselves.
        assertEquals(
            listOf("AB", "CFE", "FE"),
            directions(group("AB", 90, daily), group("CFE", 50, daily), group("EF", 40, daily)),
        )
    }

    @Test
    fun `hubStations lists a single route as isolated`(@TempDir tmp: Path) {
        filterRail(gtfs, tmp.resolve("rail"))
        val out = tmp.resolve("hub_stations.html")
        hubStations(tmp.resolve("rail"), out)
        val page = withoutLayout(out.readText())
        assertContains(page, "1 touching no hub station")
        assertContains(
            page,
            "<td class=\"name\">RE1</td><td class=\"type\">Regional <small>106</small></td>" +
                "<td>Aheim Hbf</td><td>–</td><td>Cstadt</td>" +
                "<td class=\"stops\" data-tooltip=\"Aheim Hbf\nBdorf\nCstadt\">" +
                "<small>0 / 1 / 1 stops between</small></td>" +
                "<td class=\"time\"><small>20 min</small></td>" +
                "<td class=\"agency\"><small>DB Regio</small></td>",
        )
    }

    @Test
    fun `routeCounts counts the routes by prefix, type and agency`(@TempDir tmp: Path) {
        filterRail(gtfs, tmp.resolve("rail"))
        val report = routeCounts(tmp.resolve("rail"))
        assertContains(report, "prefix\troute_type\troutes\nRE\t106\t1\n")
        assertContains(report, "prefix\troute_type\tagency\troutes\nRE\t106\tDB Regio\t1\n")
    }

    @Test
    fun `longDistanceStations counts the routes stopping at each station`(@TempDir tmp: Path) {
        filterRail(gtfs, tmp.resolve("rail"))
        val stations = loadRailStations(tmp.resolve("rail"))
        assertEquals(listOf("A", "B", "C"), stations.map { it.id })
        val aheim = stations.first()
        assertEquals("Aheim Hbf", aheim.name)
        assertEquals(listOf("RE1" to "DB Regio"), aheim.regionalRoutes.map { it.shortName to it.agency })
        assertEquals(0, aheim.longDistanceRoutes.size)
        assertEquals(0, aheim.longDistanceTripDays)

        val out = tmp.resolve("long-distance_stations.html")
        longDistanceStations(tmp.resolve("rail"), out, top = 50)
        assertContains(out.readText(), "The 0 stations with the most long-distance trip-days")
    }

    @Test
    fun `longDistanceStations lists the stations with the most long-distance trip-days`() {
        fun station(id: String, tripDays: Long, longDistance: List<String>, regional: List<String>) = RailStation(
            id,
            "Station $id",
            tripDays,
            longDistance.map { RouteInfo(it, RouteType(101), "DB Fernverkehr") },
            regional.map { RouteInfo(it, RouteType(106), if (it == "S1") "S-Bahn" else "DB Regio") },
        )
        val stations = listOf(
            station("mixed", 50, listOf("ICE 1"), listOf("RE3", "RE3", "S1")),
            station("regional", 0, emptyList(), listOf("RE2")),
            station("pure", 100, listOf("ICE 1", "ICE 2"), emptyList()),
            station("rare", 10, listOf("IC 3"), emptyList()),
        )
        val listed = longDistanceStations(stations, top = 2)
        assertEquals(listOf("pure", "mixed"), listed.map { it.id })

        val page = withoutLayout(longDistanceStationsPage(listed))
        assertContains(
            page,
            "<tr><td class=\"number\">2</td>" +
                "<td class=\"name\">Station mixed <small>mixed</small></td><td class=\"number\">50</td>" +
                "<td class=\"number routes\" data-tooltip=\"DB Fernverkehr: ICE 1\">1</td>" +
                "<td class=\"number routes\" data-tooltip=\"DB Regio: RE3\nS-Bahn: S1\">3</td></tr>",
        )
    }

    /** The rail data of the test data set after replacing [old] by [new] in the GTFS table [table]. */
    private fun railWith(tmp: Path, table: String, old: String, new: String): Path {
        val source = Files.createDirectories(tmp.resolve("gtfs"))
        for (file in gtfs.listDirectoryEntries()) Files.copy(file, source.resolve(file.name))
        // Git may have checked out the files with CRLF, which must not be mixed with the LF of [new].
        source.resolve("$table.txt").let { it.writeText(it.readText().replace("\r\n", "\n").replace(old, new)) }
        return tmp.resolve("rail").also { filterRail(source, it) }
    }

    /** The suffixes of routes given as "id name trip-days stations", with a letter for each station. */
    private fun suffixes(vararg routes: String) = routeSuffixes(
        routes.map { route ->
            val (id, name, tripDays, stations) = route.split(" ")
            RouteStops(id, name, tripDays.toLong(), stations.map { it.toString() }.toSet())
        },
    )

    @Test
    fun `routes of the same short name that share a station get suffixes by their trip days`() {
        // r1 and r3 share a station only with r2, which comes last. r4 and r5 are in another region, r6 is alone.
        assertEquals(
            mapOf("r1" to "c", "r2" to "b", "r3" to "a", "r4" to "a", "r5" to "b"),
            suffixes("r1 RB1 10 AB", "r3 RB1 30 CD", "r2 RB1 20 BC", "r5 RB1 5 XY", "r4 RB1 5 YZ", "r6 RB1 90 Q"),
        )
        // Another name is no variant, nor is a missing one.
        assertEquals(emptyMap(), suffixes("r1 RB1 1 AB", "r2 RB2 1 AB", "r3  1 AB", "r4  1 AB"))
        assertEquals(mapOf("r1" to "-1", "r2" to "-2"), suffixes("r1 RE6a 2 AB", "r2 RE6a 1 AB"))
        val many = suffixes(*Array(28) { "r$it S1 ${100 - it} A" })
        assertEquals(listOf("a", "z", "aa", "ab"), listOf(0, 25, 26, 27).map { many["r$it"] })
    }

    @Test
    fun `a regional route has the same name in all steps, also if its variant is not regional`(@TempDir tmp: Path) {
        // The bus becomes a long-distance train stopping at Bdorf, as RE1 does.
        val rail = railWith(tmp, "routes", "B1,2,100,,700", "B1,2,RE1,,101")
        assertEquals(mapOf("R1" to "RE1a", "B1" to "RE1b"), loadRoutes(rail).routes.associate { it.id to it.name })
        assertEquals(mapOf("R1" to "RE1a"), loadRegionalTrips(rail).routes.mapValues { it.value.name })
    }

    @Test
    fun `several stops in a row at the same station are one in all steps`(@TempDir tmp: Path) {
        // T1 stops at both platforms of Aheim before going on.
        val rail = railWith(
            tmp,
            "stop_times",
            "T1,23:50:00,23:50:00,A:1,1",
            "T1,23:40:00,23:41:00,A:2,0\nT1,23:50:00,23:50:00,A:1,1",
        )
        val span = loadRoutes(rail).routes.single().mainSpans.single()
        assertEquals(listOf("A", "B", "C"), span.stationIds)
        assertEquals(1L, span.intermediateStops.max)
        // Counted from leaving Aheim, not from its first platform.
        assertEquals(20 * 60L, span.travelSecs.max)
        val regional = loadRegionalTrips(rail).trips.map { it.stations }
        assertEquals(setOf(listOf("A", "B", "C"), listOf("C", "A")), regional.toSet())
    }

    @Test
    fun `the trains of long-distance agencies count as long-distance whatever their route type`(@TempDir tmp: Path) {
        assertEquals(
            listOf(true, true, false, true, false),
            listOf(101 to null, 103 to "SBB", 106 to "DB Regio", 106 to "WESTbahn", 106 to null)
                .map { (code, agency) -> routeType(code, agency).isLongDistance },
        )
        val types = listOf(106 to "DB Regio", 106 to "WESTbahn", 100 to null, 101 to null)
        val regional = types.filter { (code, agency) -> routeType(code, agency).isRegional }
        assertEquals(listOf(106 to "DB Regio"), regional)
        // The code stays the same, but the name tells them apart from the regional ones.
        assertEquals(
            listOf("Regional" to 106, "Other Long Distance" to 106, "High Speed" to 101),
            listOf(106 to "DB Regio", 106 to "WESTbahn", 101 to "WESTbahn")
                .map { (code, agency) -> routeType(code, agency).let { it.name to it.code } },
        )
        val rail = railWith(tmp, "agency", "DB Regio", "WESTbahn")
        val aheim = loadRailStations(rail).first()
        assertEquals(listOf("RE1"), aheim.longDistanceRoutes.map { it.shortName })
        assertEquals(0, aheim.regionalRoutes.size)
        assertEquals("WESTbahn", loadRoutes(rail).routes.single().agency)
        // Four regular trips are enough for a main route span.
        val groups = listOf(group("AB", 100, weeks(7, trips = 20)), group("AC", 28, weeks(7, trips = 4)))
        assertEquals(
            listOf(1, 2),
            listOf("DB Regio", "WESTbahn").map {
                Route("R", "RE1", routeType(106, it), groups, emptyMap(), it).mainSpans.size
            },
        )
    }

    /** That many [trips] on the same weekday in each of [weeks] weeks, [day] days after the first Monday. */
    private fun weeks(weeks: Int, trips: Int, day: Long = 0): Map<LocalDate, Int> =
        (0L until weeks).associate { LocalDate.of(2026, 10, 26).plusDays(7 * it + day) to trips }

    /**
     * A trip group of the stations named by the letters of [stations], with the trips on each date and the
     * trip days of its [travelSecs].
     */
    private fun group(
        stations: String,
        tripDays: Long,
        tripsOn: Map<LocalDate, Int>,
        vararg travelSecs: Pair<Long, Long>,
    ) = TripGroup(stations.map { it.toString() }, tripDays, tripsOn, mapOf(*travelSecs))

    /** The ends of the main route spans of a route with [groups], the primary one first. */
    private fun mainEnds(vararg groups: TripGroup, type: Int = 106) =
        Route("R", "RE1", RouteType(type), groups.toList(), emptyMap()).mainSpans.map {
            it.firstStation + it.lastStation
        }

    @Test
    fun `regularTrips counts the trips on the same weekday in at least 5 weeks`() {
        assertEquals(0, regularTrips(emptyMap()))
        assertEquals(listOf(0, 3), listOf(4, 5).map { regularTrips(weeks(it, trips = 3)) })
        // Four Mondays and four Tuesdays are not five of the same weekday.
        assertEquals(0, regularTrips(weeks(4, trips = 3) + weeks(4, trips = 3, day = 1)))
        // Two trips run on seven Mondays, a third one on only four of them.
        assertEquals(2, regularTrips(listOf(weeks(7, trips = 2), weeks(4, trips = 1)).total()))
        // The best weekday counts, not the sum of both.
        assertEquals(5, regularTrips(weeks(7, trips = 3) + weeks(5, trips = 5, day = 2)))
    }

    @Test
    fun `main route spans have at least 8 regular trips, counting both directions together`() {
        val primary = group("AB", 100, weeks(7, trips = 20))
        assertEquals(listOf("AB"), mainEnds(primary, group("AC", 49, weeks(7, trips = 7))))
        assertEquals(listOf("AB", "AC"), mainEnds(primary, group("AC", 40, weeks(5, trips = 8))))
        assertEquals(listOf("AB"), mainEnds(primary, group("AC", 32, weeks(4, trips = 8))))
        // Long-distance routes need only 4.
        val rare = listOf(3, 4).map { group("AC", 7L * it, weeks(7, trips = it)) }
        assertEquals(listOf(listOf("AB"), listOf("AB")), rare.map { mainEnds(primary, it) })
        assertEquals(listOf(listOf("AB"), listOf("AB", "AC")), rare.map { mainEnds(primary, it, type = 102) })
        // Both directions together.
        val there = group("AC", 28, weeks(7, trips = 4))
        assertEquals(listOf("AB"), mainEnds(primary, there))
        assertEquals(listOf("AB", "AC"), mainEnds(primary, there, group("CA", 28, weeks(7, trips = 4))))
        // Two weekdays don't add up.
        assertEquals(
            listOf("AB"),
            mainEnds(primary, group("AC", 56, weeks(7, trips = 4) + weeks(7, trips = 4, day = 1))),
        )
    }

    @Test
    fun `the primary route span is the regular one with the most trip days, if there is one`() {
        val often = group("AB", 80, weeks(4, trips = 20))
        // Two trips that only together run in 5 weeks.
        val first = group("ACD", 3, weeks(3, trips = 1))
        val second = group("AD", 2, (weeks(5, trips = 1) - weeks(3, trips = 1).keys))
        assertEquals(listOf("AD"), mainEnds(often, first, second))
        assertEquals(listOf("AB"), mainEnds(often, first))
        assertTrue(route("R", "RE1", first, second).mainSpans.first().isRegular)
        assertFalse(route("R", "RE1", first, often).mainSpans.first().isRegular)
    }

    /** A route with the trip groups [groups], whose stations are named by their IDs. */
    private fun route(id: String, shortName: String, vararg groups: TripGroup, suffix: String = "") =
        Route(id, shortName, RouteType(106), groups.toList(), emptyMap(), suffix = suffix)

    @Test
    fun `toListedSpans lists the main route spans with their typical stop sequences`() {
        // A–C is the primary route span, A–D the other main one. Most trips between A and C run via X, but more
        // trips stopping at both A and C run via B.
        val daily = weeks(7, trips = 8)
        val route = route("R", "RE1", group("AXC", 50, daily), group("ABC", 10, daily), group("ABCD", 45, daily))
        assertEquals(
            listOf("RE1" to listOf("A", "B", "C"), "RE1" to listOf("A", "B", "C", "D")),
            toListedSpans(listOf(route)).map { it.name to it.stationIds },
        )
    }

    @Test
    fun `toListedSpans lists routes with the same name and ends once, whatever their suffix`() {
        val daily = weeks(7, trips = 8)
        // Both routes have the span A–C, and RB1b has more trip days there.
        val first = route("R1", "RB1", group("AB", 90, daily), group("AC", 50, daily), suffix = "a")
        val second = route("R2", "RB1", group("CA", 60, daily), suffix = "b")
        val other = route("R3", "RB2", group("AC", 50, daily))
        assertEquals(
            listOf("R1" to "RB1a", "R2" to "RB1b", "R3" to "RB2"),
            toListedSpans(listOf(first, second, other)).map { it.routeId to it.name },
        )
        assertEquals(
            listOf("R2" to "RB1b", "R1" to "RB1a", "R3" to "RB2"),
            toListedSpans(listOf(second, first, other)).map { it.routeId to it.name },
        )
    }

    @Test
    fun `the page of the hub stations marks routes that are not regular`() {
        val regular = route("R1", "RB1", group("AB", 35, weeks(7, trips = 5)))
        val irregular = route("R2", "RB2", group("CD", 4, weeks(4, trips = 1)))
        val names = "ABCD".map { it.toString() }.associateWith { "Station $it" }
        val listed = toListedSpans(listOf(regular, irregular))
        assertEquals(listOf(true, false), listed.map { it.isRegular })
        val page = withoutLayout(hubStationsPage(hubOverview(listed, names), names))
        assertContains(page, "<td class=\"name\">RB1</td>")
        assertContains(page, "<td class=\"name\">RB2 <small>irregular</small></td>")
    }

    @Test
    fun `hubOverview finds hubs, stopping routes and isolated routes`() {
        val names = "ABCDEFGHIJKLMNOPQR".map { it.toString() }.associateWith { "Station $it" }
        val re1 = ListedSpan("r1", "RE1", RouteType(106), listOf("A", "B", "C"))
        val re2 = ListedSpan("r2", "RE2", RouteType(106), listOf("D", "A"))
        val ice = ListedSpan("r3", "ICE", RouteType(101), listOf("D", "A", "C"))
        // Both route spans of S1 end at E, which makes E no hub. The first one ends at F, where RB9 stops,
        // which makes F a hub.
        val s1a = ListedSpan("r4", "S1", RouteType(109), listOf("E", "F"))
        val s1b = ListedSpan("r4", "S1", RouteType(109), listOf("E", "F", "G"))
        val rb9 = ListedSpan("r5", "RB9", RouteType(106), listOf("I", "F", "J", "P"))
        // RB7 ends at B, where RE1 stops, which makes B a hub.
        val rb7 = ListedSpan("r6", "RB7", RouteType(106), listOf("H", "B"))
        // J has the same rank as F, so RB9 is still dangling there, which makes J a hub as well.
        val rb5 = ListedSpan("r7", "RB5", RouteType(106), listOf("J", "D"))
        // RB8 and RB6 only cross at M, where neither ends: a hub of rank 0.
        val rb8 = ListedSpan("r8", "RB8", RouteType(106), listOf("K", "M", "L"))
        val rb6 = ListedSpan("r9", "RB6", RouteType(106), listOf("N", "M", "O"))
        val rb4 = ListedSpan("r10", "RB4", RouteType(106), listOf("Q", "R"))
        val overview = hubOverview(listOf(re1, re2, ice, s1a, s1b, rb9, rb7, rb5, rb8, rb6, rb4), names)

        assertEquals(listOf("D", "A", "C", "F", "B", "J", "M"), overview.hubs.map { it.stationId })
        // Routes run from their end that comes first among the hubs.
        val rb5FromD = rb5.copy(stationIds = listOf("D", "J"))
        val s1aFromF = s1a.copy(stationIds = listOf("F", "E"))
        val rb7FromB = rb7.copy(stationIds = listOf("B", "H"))
        assertEquals(
            listOf(
                listOf(re2, ice, rb5FromD),
                listOf(re1, re2),
                listOf(re1, ice),
                listOf(s1aFromF),
                listOf(rb7FromB),
                listOf(rb5FromD),
                emptyList(),
            ),
            overview.hubs.map { it.ending },
        )
        assertEquals(
            listOf(emptyList(), listOf(ice), emptyList(), listOf(s1b, rb9), listOf(re1), listOf(rb9), listOf(rb8, rb6)),
            overview.hubs.map { it.stopping },
        )
        assertEquals(listOf(rb4), overview.isolated)

        val page = withoutLayout(hubStationsPage(overview, names))
        assertContains(page, "<section id=\"hub2\"><h2>Station A <small>2 routes starting or ending, 1 stopping")
        // Under hub A, A is not a link to itself; D is a link to its own section.
        assertContains(page, "<td><a href=\"#hub1\">Station D</a></td><td>–</td><td>Station A</td>")
        assertContains(page, "0 routes starting or ending, 2 stopping</small></h2><h3>Stopping here</h3>")
    }

    @Test
    fun `network writes the lines of the regional network`(@TempDir tmp: Path) {
        filterRail(gtfs, tmp.resolve("rail"))
        val out = tmp.resolve("network.json")
        val reports = tmp.resolve("reports")
        val routesOut = tmp.resolve("routes.json")
        assertTrue(regionalNetwork(tmp.resolve("rail"), NetworkStepFiles(out, routesOut, reports)))
        val networkRoutes = Json.decodeFromString<RoutesFile>(routesOut.readText())
        assertEquals(listOf("RE1"), networkRoutes.routes.name)
        assertEquals(listOf(listOf(0, 0, 2)), networkRoutes.routes.coverage)
        // The route span Aheim – Cstadt stops at Bdorf; T3 skips it.
        assertEquals(listOf(listOf<Int?>(0, 1, 2)), networkRoutes.mainRouteSpans.stops)
        assertEquals(listOf(listOf(0, 0, 2)), networkRoutes.mainRouteSpans.path)
        assertEquals(emptyList(), networkRoutes.hubs.node)
        val file = Json.decodeFromString<NetworkFile>(out.readText())
        assertEquals(listOf("Aheim Hbf", "Bdorf", "Cstadt"), file.nodes.name)
        assertEquals(listOf(5200000, 5210000, 5220000), file.nodes.lat)
        // T3 runs from Cstadt to Aheim without stopping at Bdorf, as fast as the trips stopping there.
        assertEquals(listOf(listOf(0, 1, 2)), file.lines.nodes)
        assertEquals(listOf(listOf(480L, 660L)), file.lines.medianSecs)
        assertEquals(listOf(listOf(578L, 578L)), file.lines.tripDays)
        assertEquals(listOf("kind,stations,station_ids,involved"), reports.resolve(ODDITIES_FILE).readLines())
        for (report in listOf(SECTION_DOUBTS_FILE, PATHING_DOUBTS_FILE)) {
            assertEquals(1, reports.resolve(report).readLines().size)
        }
    }

    @Test
    fun `network applies the input file, and its report can be used as one`(@TempDir tmp: Path) {
        val rail = tmp.resolve("rail")
        filterRail(gtfs, rail)
        val out = tmp.resolve("network.json")
        val reports = tmp.resolve("reports")
        val decisions = tmp.resolve("decisions.csv")

        fun run() = regionalNetwork(rail, NetworkStepFiles(out, tmp.resolve("s.json"), reports, decisions))

        fun lines() = Json.decodeFromString<NetworkFile>(out.readText()).lines.nodes

        fun report() = reports.resolve(SECTION_DOUBTS_FILE).readText()
        val ids = loadRegionalTrips(rail).stations.entries.associate { it.value.name to it.key }
        val header = "from_id,from_name,to_id,to_name,decision,comment"

        fun row(decision: String) = "${ids["Cstadt"]},Cstadt,${ids["Aheim Hbf"]},Aheim Hbf,$decision,"
        decisions.writeText("$header\n${row("section")}why\n")
        assertTrue(run())
        assertEquals(listOf(listOf(0, 1, 2, 0)), lines())
        val written = parseCsv(report()).map { it.fields }
        assertEquals(listOf("section", "why", "manual", "no-section"), written[1].slice(4..7))
        // The whole report is a valid input file.
        decisions.writeText(report())
        assertTrue(run())
        assertEquals(written, parseCsv(report()).map { it.fields })

        decisions.writeText("$header\n${row("no-section")}\n")
        assertTrue(run())
        assertEquals(listOf(listOf(0, 1, 2)), lines())
        assertEquals("manual manual-redundant", parseCsv(report())[1].fields[6])

        out.writeText("old")
        decisions.writeText("$header\n${row("")}\n")
        assertFalse(run())
        assertEquals("old", out.readText())
    }

    @Test
    fun `parseLineSectionDecisions reports all mistakes together`() {
        val stations = mapOf("a" to "Astadt Hbf", "b" to "Bheim, Bahnhof", "c" to "Cdorf")
            .mapValues { StationInfo(it.value, null, null) }

        fun parse(vararg rows: String) = parseLineSectionDecisions(
            (listOf("from_id,from_name,to_id,to_name,decision,comment,x") + rows).joinToString("\n"),
            stations,
        )
        val good = parse("a,\"astadt, hbf\",b,Bheim,section,\"so, \"\"yes\"\"\",1,2", "", "gone,Old,c,Cdorf,ignore")
        assertEquals(emptyList(), good.errors)
        assertEquals(listOf(Decision.SECTION, Decision.IGNORE), good.decisions.values.map { it.decision })
        assertEquals("so, \"yes\"", good.decisions.getValue(Hop("a", "b")).comment)
        val bad = parse(
            "a,Astadt Hbf,b,Bheim,,",
            "b,Bheim,a,Astadt Hbf,no-section,",
            "a,Astadt Hbf,c,Bheim,perhaps,",
            "b,Bheim,b,Bheim,no-section,",
        )
        assertEquals(
            listOf(
                "line 2: no decision",
                "line 3: second row for the hop b – a",
                "line 4: unknown decision \"perhaps\", expected one of: section, no-section, ignore",
                "line 4: the name of c is \"Cdorf\", not \"Bheim\"",
                "line 5: a hop needs two different station IDs",
            ),
            bad.errors,
        )
        assertEquals(1, parseLineSectionDecisions("a,b\n", stations).errors.size)
    }

    @Test
    fun `parsePathingDecisions reports all mistakes together`() {
        val stations = mapOf("a" to "Astadt", "b" to "Bheim", "c" to "Cdorf", "d" to "Dburg")
            .mapValues { StationInfo(it.value, null, null) }

        fun parse(vararg rows: String) = parsePathingDecisions(
            (listOf("from_id,from_name,to_id,to_name,route,via_ids,via_names,comment") + rows).joinToString("\n"),
            stations,
        )
        val good = parse("a,Astadt,b,Bheim,RE1,c d,Cdorf > Dburg,why", "b,Bheim,a,Astadt,,direct,,")
        assertEquals(emptyList(), good.errors)
        assertEquals(
            listOf(HopOfRoute(Hop("a", "b"), "RE1"), HopOfRoute(Hop("a", "b"), "")),
            good.decisions.keys.toList(),
        )
        assertEquals(listOf(listOf("c", "d"), emptyList()), good.decisions.values.map { it.viaIds })
        val bad = parse(
            "a,Astadt,b,Bheim,RE1,,,",
            "b,Bheim,a,Astadt,RE1,c,Dburg,",
            "a,Astadt,b,Bheim,RE2,c c,Cdorf,",
            "a,Astadt,b,Bheim,RE3,b,Bheim,",
        )
        assertEquals(
            listOf(
                "line 2: no via_ids",
                "line 3: the name of c is \"Cdorf\", not \"Dburg\"",
                "line 3: second row for the hop b – a of RE1",
                "line 4: 2 via_ids, but 1 via_names",
                "line 4: a via station is given twice",
                "line 5: a via station is an end of the hop",
            ),
            bad.errors,
        )
    }

    @Test
    fun `namesAgree is lenient, but tells the stations of a town apart`() {
        assertTrue(namesAgree("Frankfurt (Main) Südbahnhof", "Frankfurt Süd"))
        assertTrue(namesAgree("Fulda Bahnhof", "FULDA"))
        assertTrue(namesAgree("Köln, Hauptbahnhof", "Köln Hbf"))
        assertFalse(namesAgree("Frankfurt (Main) Hbf", "Frankfurt (Main) Süd"))
        assertFalse(namesAgree("", "Fulda"))
    }

    @Test
    fun `network writes nothing if a trip is too long`(@TempDir tmp: Path) {
        filterRail(gtfs, tmp.resolve("rail"))
        val out = tmp.resolve("network.json")

        // The trips of RE1 are 26 km long.
        val files = NetworkStepFiles(out, tmp.resolve("s.json"), tmp.resolve("reports"))
        fun run(maxTripKm: Int) = regionalNetwork(tmp.resolve("rail"), files, maxTripKm = maxTripKm)
        assertFalse(run(25))
        assertFalse(out.exists())
        val errors = overlongTrips(loadRegionalTrips(tmp.resolve("rail")), 25)
        assertEquals(2, errors.size)
        assertContains(errors, "RE1 of DB Regio (route R1), Aheim Hbf – Cstadt: 26 km, 2 trips")
        assertTrue(run(26 + 1))
    }

    @Test
    fun `loadRegionalTrips leaves out the given agencies`(@TempDir tmp: Path) {
        filterRail(gtfs, tmp)
        assertEquals(3, loadRegionalTrips(tmp).trips.size)
        assertEquals(3, loadRegionalTrips(tmp, without = emptySet()).trips.size)
        assertEquals(0, loadRegionalTrips(tmp, without = setOf("DB Regio")).trips.size)
    }

    @Test
    fun `routes of the type Railway are regional only for the listed agencies`(@TempDir tmp: Path) {
        val types = listOf("NE-Zug (VVS)", "CD", null).map { routeType(100, it) }
        assertEquals(listOf(true, false, false), types.map { it.isRegional })
        assertEquals(listOf(false, false, false), types.map { it.isLongDistance })
        assertEquals(listOf(false, false, true), types.map { it.isUnknownRailway })
        assertEquals(listOf("Other Regional", "Railway", "Railway"), types.map { it.name })
        val withoutDigit = listOf("DB-Zug  (nicht VVS)", "Chemnitzer Modell")
        assertTrue(withoutDigit.all { routeType(100, it).isRegional && routeType(100, it + "1").isRegional })
        // The agency makes no difference for the other types.
        assertEquals(RouteType(106), routeType(106, "NE-Zug (VVS)"))
        assertEquals(RouteType(106), routeType(106, null))
        assertEquals(emptySet(), regionalRailwayAgencies intersect otherRailwayAgencies)

        // RE1 with the type "Railway" for another agency: the number of regional trips, the unknown agencies, and
        // whether the network step succeeds.
        fun result(agency: String): Triple<Int, Set<String>, Boolean> {
            val dir = Files.createDirectories(tmp.resolve(agency))
            val gtfsDir = Files.createDirectories(dir.resolve("gtfs"))
            for (file in gtfs.listDirectoryEntries()) Files.copy(file, gtfsDir.resolve(file.name))
            gtfsDir.resolve("routes.txt").let { it.writeText(it.readText().replace(",106", ",100")) }
            gtfsDir.resolve("agency.txt").let { it.writeText(it.readText().replace("DB Regio", agency)) }
            val rail = dir.resolve("rail").also { filterRail(gtfsDir, it) }
            val input = loadRegionalTrips(rail)
            val out = dir.resolve("network.json")
            val written =
                regionalNetwork(rail, NetworkStepFiles(out, dir.resolve("routes.json"), dir.resolve("reports")))
            assertEquals(written, out.exists())
            return Triple(input.trips.size, input.unknownRailwayAgencies, written)
        }
        assertEquals(Triple(3, emptySet(), true), result("NE-Zug (VVS)"))
        assertEquals(Triple(0, setOf("New Agency"), false), result("New Agency"))
        val rail = railWith(tmp, "agency", "DB Regio", "CD")
        assertEquals(emptySet(), loadRegionalTrips(rail).unknownRailwayAgencies)
    }

    @Test
    fun `specialRoutes lists only the routes with an unusual prefix`(@TempDir tmp: Path) {
        val header = "route_short_name,route_type,agency,excluded,num_trips,num_trip_days,km,num_stops," +
            "first_station,last_station,route_id"

        fun report(shortName: String, agency: String): List<String> {
            val source = Files.createDirectories(tmp.resolve("gtfs-$shortName"))
            for (file in gtfs.listDirectoryEntries()) Files.copy(file, source.resolve(file.name))
            source.resolve("routes.txt").let { it.writeText(it.readText().replace(",RE1,", ",$shortName,")) }
            source.resolve("agency.txt").let { it.writeText(it.readText().replace("DB Regio", agency)) }
            filterRail(source, tmp.resolve("rail-$shortName"))
            val out = tmp.resolve("$shortName.csv")
            specialRoutes(tmp.resolve("rail-$shortName"), out)
            return out.readLines()
        }
        assertEquals(listOf(header), report("RE1", "DB Regio"))
        assertEquals(
            listOf(header, "REX1,106,WESTbahn,true,3,867,26,3,Aheim Hbf,Cstadt,R1"),
            report("REX1", "WESTbahn"),
        )
    }

    @Test
    fun `loadRegionalTrips leaves out the trips with a missing time`(@TempDir tmp: Path) {
        val rail = tmp.resolve("rail")
        filterRail(gtfs, rail)
        val stopTimes = rail.resolve("stop_times.parquet")
        val withGap = tmp.resolve("stop_times.parquet")
        openDuckDb().use { db ->
            val gap = "trip_id = 'T1' AND stop_sequence = 2"
            db.exec(
                "COPY (SELECT * REPLACE (CASE WHEN $gap THEN NULL ELSE arrival_secs END AS arrival_secs) " +
                    "FROM ${sqlPath(stopTimes)}) TO ${sqlPath(withGap)} (FORMAT parquet)",
            )
        }
        Files.move(withGap, stopTimes, StandardCopyOption.REPLACE_EXISTING)
        val input = loadRegionalTrips(rail)
        assertEquals(1, input.untimed)
        assertEquals(2, input.trips.size)
    }

    /** A copy of the GTFS data in [tmp] with R1 as a long-distance route and with German station IDs. */
    private fun longDistanceGtfs(tmp: Path): Path {
        val source = Files.createDirectories(tmp.resolve("gtfs"))
        for (file in gtfs.listDirectoryEntries()) Files.copy(file, source.resolve(file.name))
        source.resolve("routes.txt").let { it.writeText(it.readText().replace(",RE1,,106", ",10,,101")) }
        for (table in listOf("stops.txt", "stop_times.txt")) {
            source.resolve(table).let { it.writeText(it.readText().replace(Regex("\\b([ABC])\\b"), "de:1:$1")) }
        }
        return source
    }

    @Test
    fun `longDistanceNetwork has only the long-distance trips and decisions of its own`(@TempDir tmp: Path) {
        // Beside the regional route R1, there is a long-distance route R2 with the same trips.
        val source = Files.createDirectories(tmp.resolve("gtfs"))
        for (file in gtfs.listDirectoryEntries()) Files.copy(file, source.resolve(file.name))

        fun append(table: String, rows: (List<String>) -> List<String>) = source.resolve(table).let {
            it.writeText((it.readLines() + rows(it.readLines())).joinToString("\n") + "\n")
        }
        append("routes.txt") { listOf("R2,1,10,,101") }
        append("trips.txt") { lines ->
            lines.filter { it.startsWith("R1,") }.map { it.replace("R1,", "R2,").replace(",T", ",L") }
        }
        append("stop_times.txt") { lines ->
            lines.filter { it.startsWith("T") && !it.startsWith("T4") }.map { it.replaceFirst("T", "L") }
        }
        val rail = tmp.resolve("rail").also { filterRail(source, it) }

        fun files(name: String): NetworkStepFiles {
            val dir = Files.createDirectories(tmp.resolve(name))
            return NetworkStepFiles(
                dir.resolve("network.json"),
                dir.resolve("routes.json"),
                dir,
                dir.resolve("sections.csv"),
                dir.resolve("pathing.csv"),
            )
        }
        val (abstract, regional) = files("long-distance") to files("regional")

        fun network(files: NetworkStepFiles) = Json.decodeFromString<NetworkFile>(files.network.readText())
        assertTrue(longDistanceNetwork(rail, abstract))
        assertTrue(regionalNetwork(rail, regional))
        assertEquals(listOf(listOf(0, 1, 2)), network(abstract).lines.nodes)
        val routeNames = listOf(abstract, regional)
            .map { Json.decodeFromString<RoutesFile>(it.routes.readText()).routes.name }
        assertEquals(listOf(listOf("10"), listOf("RE1")), routeNames)
        assertEquals(listOf(101, 102, 103), network(abstract).source.routeTypes)
        assertEquals(longDistanceAgencies.toList(), network(abstract).source.longDistanceAgencies)
        assertFalse("longDistanceAgencies" in regional.network.readText())

        // A decision for one network leaves the other as it is.
        val before = regional.network.readText()
        abstract.sectionDecisions!!.writeText(
            "from_id,from_name,to_id,to_name,decision,comment\nA,Aheim Hbf,C,Cstadt,section,\n",
        )
        assertTrue(longDistanceNetwork(rail, abstract))
        assertTrue(regionalNetwork(rail, regional))
        assertEquals(listOf(listOf(0, 1, 2, 0)), network(abstract).lines.nodes)
        assertEquals(before, regional.network.readText())

        // Mistakes in the input file stop the step.
        abstract.network.writeText("old")
        abstract.pathingDecisions!!.writeText("from_id\n")
        assertFalse(longDistanceNetwork(rail, abstract))
        assertEquals("old", abstract.network.readText())
    }

    @Test
    fun `longDistanceSections derives a network from the long-distance trips only`(@TempDir tmp: Path) {
        // Only German stations are reported.
        val source = longDistanceGtfs(tmp)
        val rail = tmp.resolve("rail")
        filterRail(source, rail)
        assertEquals(3, loadLongDistanceTrips(rail).trips.size)
        assertEquals(0, loadRegionalTrips(rail).trips.size)

        val firstWeek = LocalDate.of(2026, 11, 2)..LocalDate.of(2026, 11, 8)
        assertEquals(listOf(5L, 5L, 5L), during(loadLongDistanceTrips(rail), firstWeek).trips.map { it.times.days })

        longDistanceSections(rail, tmp)
        fun rows(file: String) = tmp.resolve(file).readLines().drop(1).map { it.split(",") }
        // The non-stop trip from Cstadt fits the line via Bdorf. There is no regional network to compare with.
        assertEquals(
            setOf("Aheim Hbf" to "Bdorf", "Bdorf" to "Cstadt"),
            rows(LONG_DISTANCE_SECTIONS_FILE).map { it[1] to it[3] }.toSet(),
        )
        assertTrue(rows(LONG_DISTANCE_SECTIONS_FILE).all { "NO_STATION" in it })
        assertEquals(listOf("Aheim Hbf > Bdorf > Cstadt"), rows(LONG_DISTANCE_HOPS_FILE).map { it.last() })
        assertEquals(0, rows(NEW_PARALLEL_SECTIONS_FILE).size)

        // A much faster non-stop trip needs a line of its own.
        source.resolve("stop_times.txt").let { it.writeText(it.readText().replace("09:20:00", "09:05:00")) }
        filterRail(source, rail)
        longDistanceSections(rail, tmp)
        val newParallel = rows(NEW_PARALLEL_SECTIONS_FILE).single()
        assertEquals(listOf("Aheim Hbf > Bdorf > Cstadt", "20"), newParallel.subList(13, 15))
        assertEquals(listOf("TOO_FAST", "TOO_FAST"), newParallel.subList(19, 21))
        assertEquals("20", newParallel.last())
    }

    @Test
    fun `gtfsMetadata reads the JSON5 file describing the GTFS data set`(@TempDir tmp: Path) {
        assertEquals(null, gtfsMetadata(tmp))
        tmp.resolve("metadata.json5").writeText("{\n  // the date\n  \"download_date\": \"2026-11-09\",\n}\n")
        assertEquals("\"2026-11-09\"", gtfsMetadata(tmp)?.get("download_date").toString())
    }

    @Test
    fun `SavingLimits tell whether a hop fits a path`() {
        val limits = SavingLimits(
            maxSavingShare = 0.5,
            maxSavingPerStation = 100,
            maxSavingSecs = 50,
            clearSavingShare = 0.25,
            clearSavingPerStation = 50,
            clearSavingSecs = 10,
            minSavingPerStation = 30,
            minSavingSecs = 20,
            maxLossShare = 0.5,
            maxLossSecs = 100,
        )

        fun compare(saving: Long) = limits.compare(1000 - saving, 1000, 2)
        // With a saving of s: at most 0.5 * (1000 - s) + 250, and clearly at most 0.25 * (1000 - s) + 110.
        assertEquals(listOf(Fit.RATHER_FAST, Fit.TOO_FAST), listOf(500L, 501L).map(::compare))
        assertEquals(listOf(Fit.FITS, Fit.RATHER_FAST), listOf(288L, 289L).map(::compare))
        // At least 2 * 30 - 20.
        assertEquals(listOf(Fit.RATHER_SLOW, Fit.FITS), listOf(39L, 40L).map(::compare))
        // A loss of at most 0.5 * 1000 + 100.
        assertEquals(listOf(Fit.TOO_SLOW, Fit.RATHER_SLOW), listOf(-601L, -600L).map(::compare))
        // However many stations there are, at most half of the time can be saved, plus the fixed seconds.
        assertEquals(listOf(Fit.TOO_FAST, Fit.RATHER_FAST), listOf(449L, 450L).map { limits.compare(it, 1000, 20) })
        assertEquals(listOf(Fit.RATHER_FAST, Fit.FITS), listOf(489L, 490L).map { limits.compare(it, 1000, 20) })
        assertEquals(1000, limits.longestPossible(450))
    }

    @Test
    fun `SavingLimits are read from name-value pairs`() {
        assertEquals(SavingLimits().minSavingSecs, SavingLimits.parse("").minSavingSecs)
        val limits = SavingLimits.parse("minSavingSecs=5, maxLossShare=0.5")
        assertEquals(listOf(5L, 0.5, 90L), listOf(limits.minSavingSecs, limits.maxLossShare, limits.maxLossSecs))
        for (wrong in listOf("minSavingSec=5", "minSavingSecs", "minSavingSecs=x", "clearSavingSecs=1000")) {
            assertFailsWith<IllegalArgumentException> { SavingLimits.parse(wrong) }
        }
    }

    /** A trip group stopping at the stations named by the letters of [stations] at the seconds [times]. */
    private fun timedGroup(stations: String, vararg times: Long, days: Long = 10): TimedTripGroup {
        val secs = times.toList()
        return TimedTripGroup(
            "r",
            stations.map {
                it.toString()
            },
            listOf(TimedTrip(secs, secs, days)),
            emptyMap(),
            true,
        )
    }

    @Test
    fun `deriveNetwork finds line sections, joins them to lines and warns about suspicious hops`() {
        val groups = listOf(
            timedGroup("ABCD", 0, 300, 600, 900),
            // Skips B and C, and the trips stopping there take little longer: no line section.
            timedGroup("AD", 0, 700),
            // A branch, which makes C a junction.
            timedGroup("CE", 0, 400),
            timedGroup("BC", 0, 300),
            // Far slower from B to C than the trips without a stop, so B to C is a line section.
            timedGroup("BYC", 0, 1000, 2000),
            // The trips stopping at G are much faster.
            timedGroup("DF", 0, 1000),
            timedGroup("DGF", 0, 200, 400),
            // A ring without junctions.
            timedGroup("PQR", 0, 300, 600),
            timedGroup("RSP", 0, 300, 600),
        )
        val network = deriveNetwork(groups, 10, { it }, SavingLimits())
        assertEquals(
            listOf("AB", "BC", "BYC", "CDGF", "CE", "PQRSP"),
            network.lines.map { it.stations.joinToString("") },
        )
        assertEquals(listOf(true), network.lines.filter { it.isRing }.map { it.stations.first() == "P" })
        assertEquals(setOf(Hop("D", "F")), network.doubts.keys)
        assertEquals(setOf(WarningKind.SLOW_HOP), network.doubts[Hop("D", "F")].keys)
        // The lines B – C and B – Y – C are not reported as parallel, because one of them is a single line section.
        assertEquals(
            listOf(
                "kind,stations,station_ids,involved",
                "ring,P,P,\"P > Q > R > S > P: 5.0 + 5.0 + 5.0 + 5.0 min, 10 + 10 + 10 + 10 trip days\"",
                "isolated-part,P – Q – R – S,P Q R S," +
                    "\"P > Q > R > S > P: 5.0 + 5.0 + 5.0 + 5.0 min, 10 + 10 + 10 + 10 trip days\"",
            ),
            warningsCsv(network.warnings) { it }.lines().dropLast(1),
        )
    }

    /** The rows of the report about line sections, given the trips and a decision about the hop from A to C. */
    private fun sectionReport(trips: List<LoadedTrip>, decision: Decision?): Pair<Network, List<SectionRow>> {
        val stations = trips.flatMap { it.stations }.distinct().associateWith { StationInfo(it, null, null) }
        val routes = trips.map { it.routeId }.distinct().associateWith { RouteInfo(it, RouteType(106), null) }
        val manual = listOfNotNull(decision).associate {
            Hop("A", "C") to LineSectionDecision("C", "C", "A", "A", it, "")
        }
        val decisions = manual.mapValues { it.value.decision }
        val input = NetworkInput(trips, routes, stations, 0)
        val used = withoutIgnored(input, decisions)
        val groups = timedTripGroups(used.trips)
        val limits = SavingLimits()
        val network = deriveNetwork(groups, 10, { it }, limits, decisions)
        val finder = PathFinder(network, limits, 5)
        val networkRoutes = deriveRoutes(used, groups, network, finder)
        return network to sectionRows(input, timedTripGroups(trips), manual, network, networkRoutes, finder, limits)
    }

    /** Only the rows for the hop from A to C: the other sides of a triangle can be in doubt as well. */
    private fun List<SectionRow>.fromAToC() = filter { hop(it.from.first, it.to.first) == Hop("A", "C") }

    @Test
    fun `decisions override the heuristic and the 10-date rule`() {
        fun lines(network: Network) = network.lines.map { it.stations.joinToString("") }
        // Too few dates for a line section from A to C.
        val rare = listOf(trip("r", "ABC"), trip("s", "AC", 1, 2))
        assertEquals(listOf("ABC"), lines(sectionReport(rare, null).first))
        val (network, allRows) = sectionReport(rare, Decision.SECTION)
        val rows = allRows.fromAToC()
        assertEquals(listOf("ABCA"), lines(network))
        assertEquals(false, rows.single().heuristicSection)
        assertEquals(listOf(WarningKind.MANUAL), rows.single().reasons)
        // The chain and the other path are listed in the direction of the input file.
        assertEquals(listOf("C", "B", "A"), rows.single().filling.single().first)
        assertEquals(listOf("C", "B", "A"), rows.single().otherPath?.first)

        // Without a hop chain, the heuristic makes A to C a line section, unless it is decided otherwise.
        val direct = listOf(trip("r", "AC"), trip("s", "AB"), trip("t", "BC"))
        assertEquals(listOf("ABCA"), lines(sectionReport(direct, null).first))
        val (without, ofPath) = sectionReport(direct, Decision.NO_SECTION)
        assertEquals(listOf("ABC"), lines(without))
        assertEquals(true, ofPath.single().heuristicSection)
    }

    @Test
    fun `ignore leaves out whole trips, but the report still counts them`() {
        // The trip of route s is the only one to D.
        val trips = listOf(trip("r", "ABC"), trip("s", "ACD"))
        val (network, rows) = sectionReport(trips, Decision.IGNORE)
        assertEquals(listOf("ABC"), network.lines.map { it.stations.joinToString("") })
        val row = rows.single()
        assertEquals(listOf(WarningKind.MANUAL), row.reasons)
        assertEquals(null, row.heuristicSection)
        assertEquals("s", row.mainRoute)
        assertEquals("A" to "D", row.mainRouteEnds)
        // Without a trip that has the hop, the row is of no use.
        val unused = sectionReport(trips.take(1), Decision.IGNORE).second.single()
        assertEquals(listOf(WarningKind.MANUAL, WarningKind.MANUAL_UNUSED), unused.reasons)
        assertContains(sectionDoubtsCsv(listOf(unused)), "C,C,A,A,ignore,,manual manual-unused,,,,")
        // Such rows come last.
        val extra = trips.take(1) + listOf(trip("s", "DE", step = 500), trip("s", "DF"), trip("s", "FE"))
        assertEquals(listOf("D", "C"), sectionReport(extra, Decision.IGNORE).second.map { it.from.first })
    }

    @Test
    fun `an elementary line section is unproven unless some trips are fast for all other paths`() {
        val trips = listOf(trip("r", "AC", step = 500), trip("s", "AB"), trip("t", "BC"))
        val rows = sectionReport(trips, null).second
        assertEquals(listOf(WarningKind.UNPROVEN_SECTION), rows.single().reasons)
        assertEquals("r", rows.single().doubtfulRoute)
        // A decision that agrees with a doubtful heuristic is not redundant.
        val decided = sectionReport(trips, Decision.SECTION).second.single()
        assertEquals(listOf(WarningKind.MANUAL, WarningKind.UNPROVEN_SECTION), decided.reasons)

        // Slow trips prove nothing, whether or not others fit the path via B.
        val slow = trip("q", "AC", step = 800)
        assertEquals(listOf(WarningKind.UNPROVEN_SECTION), sectionReport(trips + slow, null).second.single().reasons)
        val onlySlow = sectionReport(trips.drop(1) + slow, null).second.single()
        assertEquals(listOf(WarningKind.UNPROVEN_SECTION), onlySlow.reasons)
        // A single trip group that is too fast or rather fast is enough, and so is the lack of another path.
        for (step in listOf(100L, 300L)) {
            assertEquals(emptyList(), sectionReport(trips + trip("q", "AC", step = step), null).second.fromAToC())
        }
        assertEquals(emptyList(), sectionReport(trips.dropLast(1), null).second)
    }

    @Test
    fun `reversals and detours are told apart by what could resolve them`() {
        /** A degree of latitude is 111 km. */
        fun derive(trips: List<LoadedTrip>, decisions: Map<Hop, Decision>, lat: Map<String, Double>): NetworkRoutes {
            val stations = trips.flatMap { it.stations }.distinct()
                .associateWith { StationInfo(it, lat[it] ?: 52.0, 13.0) }
            val routes = trips.map { it.routeId }.distinct().associateWith { RouteInfo(it, RouteType(106), null) }
            val groups = timedTripGroups(trips)
            val network = deriveNetwork(groups, 10, { it }, SavingLimits(), decisions)
            val finder = PathFinder(network, SavingLimits(), 5)
            return deriveRoutes(NetworkInput(trips, routes, stations, 0), groups, network, finder)
        }

        // From A to C, the only path is via B, so the trip A – C – B passes the section from B to C twice.
        val back = listOf(trip("r", "ABC"), trip("s", "ACB", step = 600))
        val forced = derive(back, emptyMap(), emptyMap())
        assertEquals(setOf(WarningKind.FORCED_REVERSAL), forced.paths.sectionDoubts[Hop("A", "C")].keys)
        // Once it is decided that there is no line section, the question is one of pathing.
        val decided = derive(back, mapOf(Hop("A", "C") to Decision.NO_SECTION), emptyMap())
        assertEquals(emptySet(), decided.paths.sectionDoubts.keys)
        assertEquals(setOf(Hop("A", "C")), decided.paths.movedDoubts)
        assertEquals(
            setOf(WarningKind.FORCED_REVERSAL),
            decided.paths.pathingDoubts[HopOfRoute(Hop("A", "C"), "s")].keys,
        )
        assertEquals(emptyList(), decided.warnings.map { it.kind })

        val twice = derive(listOf(trip("r", "ABCB")), emptyMap(), emptyMap())
        assertEquals(listOf(WarningKind.REPEATED_SECTION), twice.warnings.map { it.kind })

        // A and C are 11 km apart, and B is 111 km away.
        val detour = derive(listOf(trip("r", "ABC"), trip("s", "AC")), emptyMap(), mapOf("B" to 53.0, "C" to 52.1))
        assertEquals(setOf(WarningKind.DETOUR), detour.paths.sectionDoubts[Hop("A", "C")].keys)
    }

    /**
     * A trip stopping every [step] seconds at the stations named by the letters of [stations], on the given [dates] of
     * November. Without dates, it has a weekly pattern and runs on seven Mondays.
     */
    private fun trip(
        route: String,
        stations: String,
        vararg dates: Int,
        tripDays: Long? = null,
        step: Long = 300,
    ): LoadedTrip {
        val on = if (dates.isEmpty()) weeks(7, trips = 1).keys.toList() else dates.map { LocalDate.of(2026, 11, it) }
        val secs = stations.indices.map { step * it }
        val times = TimedTrip(secs, secs, tripDays ?: on.size.toLong())
        return LoadedTrip(route, stations.map { it.toString() }, times, dates.isEmpty(), on)
    }

    @Test
    fun `hopsLeftOut finds the hops that run on fewer than the minimum of dates`() {
        val trips = listOf(
            trip("r", "AB"),
            // Together these run from A to C on 9 dates.
            trip("r", "AC", 1, 2, 3, 4, 5, 6),
            trip("r", "AC", 5, 6, 7, 8, 9),
            // The hop from D to E reaches 10 dates only with two trip groups, F to G only with two routes.
            trip("r", "ADE", 1, 2, 3, 4, 5),
            trip("r", "DE", 6, 7, 8, 9, 10),
            trip("r", "FG", 1, 2, 3, 4, 5),
            trip("s", "GF", 6, 7, 8, 9, 10),
            // One trip over the hop has a weekly pattern.
            trip("r", "HI", 1),
            trip("s", "HI"),
        )
        assertEquals(setOf(Hop("A", "C"), Hop("A", "D")), hopsLeftOut(timedTripGroups(trips), 10))
        assertEquals(setOf(Hop("A", "D")), hopsLeftOut(timedTripGroups(trips), 9))
    }

    @Test
    fun `deriveNetwork ignores the hop chains containing a hop that is left out`() {
        // The hop from A to C can't be replaced by the hop chain via B, because B to C runs only once.
        val trips = listOf(trip("r", "AC"), trip("r", "AB"), trip("r", "ABC", 1))

        fun lines(minDates: Int) = deriveNetwork(timedTripGroups(trips), minDates, { it }, SavingLimits())
            .lines.map { it.stations.joinToString("") }
        assertEquals(listOf("BAC"), lines(10))
        assertEquals(listOf("ABC"), lines(1))
    }

    @Test
    fun `weeklyTripGroups splits the trips by calendar week`() {
        // 1 November 2026 is a Sunday.
        val groups = weeklyTripGroups(listOf(trip("r", "AB", 1, 2, 8, 9)))
        assertEquals(listOf(26 to 10, 2 to 11, 9 to 11), groups.map { it.week!!.dayOfMonth to it.week.monthValue })
        assertEquals(listOf(1, 2, 1), groups.map { it.tripsOn.size })
        assertEquals(listOf(1L, 2L, 1L), groups.map { it.hopTimes.getValue(Hop("A", "B")).tripDays })
    }

    @Test
    fun `week by week, a closure at another time makes no line section and changes no path`() {
        val early = ((2..6) + (9..13)).toIntArray()
        val late = (16..29).toList().toIntArray()
        // Via B, trains take much longer in the later weeks. The non-stop trips run only before that.
        val trips = listOf(
            trip("r", "ABD", *early, step = 300),
            trip("r", "ABD", *late, step = 1200),
            trip("s", "AD", *early, step = 590),
        )

        fun lines(groups: List<TimedTripGroup>) =
            deriveNetwork(groups, 10, { it }, SavingLimits()).lines.map { it.stations.joinToString("") }
        assertEquals(listOf("ABDA"), lines(timedTripGroups(trips)))
        assertEquals(listOf("ABD"), lines(weeklyTripGroups(trips)))

        // Compared with the times of all weeks, the trips fit the path via C better.
        val groups = weeklyTripGroups(trips + trip("t", "ACD", step = 500))
        val finder = PathFinder(deriveNetwork(groups, 10, { it }, SavingLimits()), SavingLimits(), 5)

        fun path(week: LocalDate?) = finder.forWeek(week).pathing("A", "D", 590).path?.stations?.joinToString("")
        assertEquals("ACD", path(null))
        assertEquals("ABD", path(LocalDate.of(2026, 11, 2)))
        // Without trips in a week, a line section has the time of all weeks.
        assertEquals("ACD", path(LocalDate.of(2026, 12, 28)))
    }

    @Test
    fun `week by week, a single unusual week proves no line section`() {
        val direct = trip("s", "AC", step = 590)
        val slowWeek = direct.dates.filter { it in LocalDate.of(2026, 11, 9)..LocalDate.of(2026, 11, 15) }
        assertTrue(slowWeek.size in 1..9)
        val trips = listOf(
            direct,
            trip("r", "ABC", step = 300).on(direct.dates - slowWeek.toSet()),
            trip("r", "ABC", step = 1200).on(slowWeek),
        )
        val network = deriveNetwork(weeklyTripGroups(trips), 10, { it }, SavingLimits())
        assertEquals(listOf("ABC"), network.lines.map { it.stations.joinToString("") })
    }

    /** The lines and warnings for the hop from A to C, given the seconds and the dates of the trips having it. */
    private fun hopBesideChain(vararg hops: Pair<Long, List<Int>>): Pair<List<String>, List<String>> {
        // The trips stopping at B take 20 minutes.
        val chain = timedGroup("ABC", 0, 600, 1200)
        val groups = hops.mapIndexed { i, (secs, dates) ->
            val times = listOf(TimedTrip(listOf(0, secs), listOf(0, secs), dates.size.toLong()))
            TimedTripGroup("r$i", listOf("A", "C"), times, dates.associate { LocalDate.of(2026, 11, it) to 1 }, false)
        }
        val network = deriveNetwork(groups + chain, 10, { it }, SavingLimits())
        return network.lines.map { it.stations.joinToString("") } to
            network.doubts[Hop("A", "C")].keys.map { it.label }
    }

    @Test
    fun `deriveNetwork decides by the travel time whether a hop is a line section`() {
        val days = (1..10).toList()
        val existing = listOf("ABC")
        // A direct line from A to C closes a ring.
        val direct = listOf("ABCA")
        assertEquals(direct, hopBesideChain(500L to days).first)
        assertEquals(existing to listOf("rather-fast"), hopBesideChain(800L to days))
        assertEquals(existing to emptyList(), hopBesideChain(1100L to days))
        assertEquals(existing to listOf("rather-slow"), hopBesideChain(1500L to days))
        assertEquals(existing to listOf("slow-hop"), hopBesideChain(2000L to days))
    }

    @Test
    fun `deriveNetwork counts a verdict only if its trips together meet the 10-date rule`() {
        val days = (1..10).toList()
        val existing = listOf("ABC")
        // Too few of the trips are fast.
        assertEquals(existing to emptyList(), hopBesideChain(1100L to days, 500L to listOf(1, 2)))
        // Two routes together have enough fast trips, although most trips are slower.
        val fast = arrayOf(500L to days.take(5), 510L to days.drop(5))
        assertEquals(listOf("ABCA"), hopBesideChain(1100L to days, *fast).first)
        // No verdict has enough dates, so the one with the most trip days counts.
        assertEquals(existing to listOf("rather-slow"), hopBesideChain(1500L to days.take(6), 500L to days.drop(6)))
    }

    @Test
    fun `PathFinder takes sections, matches the travel time and reports doubtful paths`() {
        // Three lines between the junctions J and K: via P (10 min), via S (10 min 10 s), via Q and R (20 min).
        val groups = listOf(
            timedGroup("TJPKU", 0, 300, 600, 900, 1200),
            timedGroup("TJSKU", 0, 300, 610, 910, 1210),
            timedGroup("TJQRKU", 0, 300, 700, 1100, 1500, 1800),
            timedGroup("YZ", 0, 100),
        )
        val network = deriveNetwork(groups, 10, { it }, SavingLimits())
        assertEquals(
            listOf("JPK", "JQRK", "JSK", "JT", "KU", "YZ"),
            network.lines.map { it.stations.joinToString("") },
        )
        val finder = PathFinder(network, SavingLimits(), 5)
        assertEquals(
            listOf("JPK" to 600L, "JSK" to 610L, "JQRK" to 1200L),
            finder.candidates("J", "K").map { it.stations.joinToString("") to it.secs },
        )

        fun path(x: String, y: String, secs: Long) = finder.pathing(x, y, secs).let { it.outcome to it.path?.runs }
        assertEquals(PathOutcome.SECTION to listOf(LineRun(0, 2, 1)), path("K", "P", 300))
        assertEquals(PathOutcome.AMBIGUOUS to listOf(LineRun(0, 0, 2)), path("J", "K", 600))
        assertEquals(PathOutcome.MATCHED to listOf(LineRun(1, 3, 0)), path("K", "J", 1100))
        // Even the shortest path takes far longer than the hop, or far less.
        assertEquals(PathOutcome.TOO_FAST to listOf(LineRun(0, 0, 2)), path("J", "K", 100))
        assertEquals(PathOutcome.TOO_SLOW to listOf(LineRun(0, 0, 2)), path("J", "K", 3000))
        assertEquals(PathOutcome.UNCONNECTABLE to null, path("J", "Z", 100))
        assertEquals(
            listOf(LineRun(3, 1, 0), LineRun(0, 0, 2), LineRun(4, 0, 1)),
            path("T", "U", 1200).second,
        )
    }

    @Test
    fun `PathFinder keeps a hop on its line section, but reports other paths that it fits`() {
        val groups = listOf(timedGroup("TAB", 0, 300, 1000), timedGroup("APB", 0, 1000, 2000), timedGroup("BU", 0, 300))
        val network = deriveNetwork(groups, 10, { it }, SavingLimits())
        assertEquals(listOf("AB", "APB", "AT", "BU"), network.lines.map { it.stations.joinToString("") })
        val finder = PathFinder(network, SavingLimits(), 5)

        fun path(secs: Long) = finder.pathing("A", "B", secs)
        assertEquals(PathOutcome.SECTION, path(700).outcome)
        val slow = path(1900)
        assertEquals(PathOutcome.AMBIGUOUS_SECTION to listOf("A", "B"), slow.outcome to slow.path?.stations)
        assertEquals(listOf("APB"), slow.candidates.map { it.stations.joinToString("") })
    }

    /** Three lines between the junctions J and K: via P (10 min), via S (10 min 10 s), via Q and R (20 min). */
    private fun threeLines() = listOf(
        timedGroup("TJPKU", 0, 300, 600, 900, 1200),
        timedGroup("TJSKU", 0, 300, 610, 910, 1210),
        timedGroup("TJQRKU", 0, 300, 700, 1100, 1500, 1800),
    )

    @Test
    fun `pathVia passes the given stations, also in the middle of a line, and none twice`() {
        val network = deriveNetwork(threeLines(), 10, { it }, SavingLimits())
        val finder = PathFinder(network, SavingLimits(), 5)

        fun path(x: String, y: String, vararg via: String) =
            finder.pathVia(x, y, via.toList())?.stations?.joinToString("")
        assertEquals("TJSKU", path("T", "U", "S"))
        assertEquals("UKSJT", path("U", "T", "S"))
        assertEquals("TJQRKU", path("T", "U", "R"))
        // Each part is the shortest on its own: from P to S via K, so that the rest has to go around via J.
        assertEquals("PKSJQR", path("P", "R", "S"))
        assertEquals("PJSKR", path("P", "R", "J", "S"))
        assertEquals("PKSJQ", path("P", "Q", "K", "J"))
        // The wrong order, a dead end, and an unknown station.
        assertEquals(null, path("T", "U", "R", "Q"))
        assertEquals(null, path("J", "K", "T"))
        assertEquals(null, path("T", "U", "X"))
        // The line section between the two ends is only the direct path.
        assertEquals("JSKP", path("J", "P", "K"))
        assertEquals("JP", finder.direct("J", "P")?.stations?.joinToString(""))
        assertEquals(null, finder.direct("J", "K"))
        // Runs along the same line are joined, as in the candidates.
        val candidate = finder.candidates("J", "K").last()
        assertEquals(candidate.runs, finder.pathVia("J", "K", listOf("Q", "R"))?.runs)
    }

    @Test
    fun `viaFor finds the fewest stations, preferring those with many stops`() {
        val network = deriveNetwork(threeLines(), 10, { it }, SavingLimits())
        val finder = PathFinder(network, SavingLimits(), 5)
        val slow = finder.candidates("T", "U").last()
        assertEquals("TJQRKU", slow.stations.joinToString(""))
        assertEquals(listOf("R"), finder.viaFor(slow) { if (it == "Q") 1 else 2 })
        assertEquals(
            listOf("Q"),
            finder.viaFor(slow.reversed()) {
                if (it == "R") {
                    1
                } else if (it == "Q") {
                    2
                } else {
                    3
                }
            },
        )
        assertEquals(emptyList(), finder.viaFor(finder.direct("J", "P")!!) { 0 })
    }

    /** The paths and the rows of the report about pathing for [trips], given the decisions as route to via stations. */
    private fun pathingReport(
        trips: List<LoadedTrip>,
        ends: String,
        vararg decisions: Pair<String, String>,
        group: (List<LoadedTrip>) -> List<TimedTripGroup> = ::timedTripGroups,
    ): Pair<TripPaths, List<PathingRow>> {
        val stations = trips.flatMap { it.stations }.distinct().associateWith { StationInfo(it, null, null) }
        val routes = trips.map { it.routeId }.distinct().associateWith { RouteInfo(it, RouteType(106), null) }
        val (from, to) = ends.map { it.toString() }
        val entries = decisions.map { (route, via) ->
            PathingDecision(from, from, to, to, route, via.map { it.toString() }, via, "why")
        }
        val groups = group(trips)
        val input = NetworkInput(trips, routes, stations, 0)
        val network = deriveNetwork(groups, 10, { it }, SavingLimits())
        val finder = PathFinder(network, SavingLimits(), 5)
        val networkRoutes = deriveRoutes(input, groups, network, finder, entries.associateBy { it.key })
        return networkRoutes.paths to pathingRows(input, groups, networkRoutes.paths, finder)
    }

    /** Two lines from A to D, via B (10 min) and via C (20 min). Routes r and s skip B and C, r on 7 days more. */
    private val twoLines = listOf(
        trip("x", "ABD"),
        trip("y", "ACD", step = 600),
        trip("r", "AD", step = 550),
        trip("s", "AD", step = 1100),
        trip("m", "AD", step = 550),
        trip("m", "DA", 1, 2, step = 1100),
    )

    /** For each row its route, reasons, via stations, number of trip days taking the path and the path itself. */
    private fun summary(rows: List<PathingRow>) = rows.map { row ->
        val reasons = row.case.reasons.joinToString(" ") { it.label }
        val path = row.path?.stations?.joinToString("")
        listOf(row.case.route, reasons, row.viaIds?.joinToString(""), row.taken?.tripDays, path).joinToString()
    }

    @Test
    fun `mixed paths are reported with the trips that differ from most`() {
        val rows = pathingReport(twoLines, "AD").second
        assertEquals(listOf("m, mixed-paths, B, 7, ABD", "m, mixed-paths, C, 2, ACD"), summary(rows))
        assertEquals(2, rows.first().case.doubtful?.tripDays)
        assertEquals(1100, rows.first().case.doubtful?.median())
    }

    @Test
    fun `week by week, the report has the travel time of a path in all weeks`() {
        val viaB = trip("x", "ABD")
        val trips = twoLines.drop(1) + viaB.on(viaB.dates.drop(1)) +
            trip("x", "ABD", step = 250).on(viaB.dates.take(1))
        val rows = pathingReport(trips, "AD", group = ::weeklyTripGroups).second.filter { it.case.route == "m" }
        assertEquals(
            mapOf("ABD" to 600L, "ACD" to 1200L),
            rows.associate { it.path!!.stations.joinToString("") to it.path.secs },
        )
        assertEquals(listOf(listOf("B"), listOf("C")), rows.map { it.viaIds })
    }

    @Test
    fun `decisions about pathing hold for one route or for all others`() {
        val (paths, rows) = pathingReport(twoLines, "DA", "" to "C", "r" to "B")
        assertEquals(
            mapOf("r" to "ABD", "s" to "ACD", "m" to "ACD"),
            paths.taken.getValue(Hop("A", "D")).associate { it.group.routeId to it.path!!.stations.joinToString("") },
        )
        // The paths have the direction of the input file. Without its own row, r would follow the one for all routes, so its
        // row is not redundant, although the heuristic agrees with it.
        assertEquals(
            listOf(
                ", manual manual-too-fast, C, 16, DCA",
                ", manual manual-too-fast, B, null, DBA",
                "r, manual, B, 7, DBA",
            ),
            summary(rows),
        )
        assertContains(pathingDoubtsCsv(rows) { it }, "D,D,A,A,r,B,B,why,manual,manual,7,9.2,,,7,9.2,")
        assertEquals(
            listOf("r, manual manual-redundant, B, 7, ABD"),
            summary(pathingReport(twoLines, "AD", "r" to "B").second).filter {
                it.startsWith("r")
            },
        )
    }

    @Test
    fun `impossible and unused decisions are reported, and the heuristic decides`() {
        val rows = summary(pathingReport(twoLines, "AD", "r" to "X", "none" to "B", "s" to "").second)
        assertEquals(
            listOf(
                "r, manual manual-impossible, B, 7, ABD",
                "r, manual manual-impossible, X, null, null",
                "s, manual manual-impossible, C, 7, ACD",
                "s, manual manual-impossible, , null, null",
                "none, manual manual-unused, B, null, null",
            ),
            rows.filter { !it.startsWith("m") },
        )
    }

    @Test
    fun `a line section is unused if manual decisions send all its trips along another path`() {
        // The hop from A to C is a line section, because it is much faster than the path via B.
        val trips = listOf(trip("x", "ABC", step = 900), trip("r", "AC", step = 600))
        val direct = pathingReport(trips, "AC").first
        assertEquals(emptySet(), direct.sectionDoubts.keys)
        val paths = pathingReport(trips, "AC", "r" to "B").first
        assertEquals(setOf(WarningKind.UNUSED_SECTION), paths.sectionDoubts[Hop("A", "C")].keys)
        assertEquals(setOf(WarningKind.MANUAL_TOO_FAST), paths.pathingDoubts[HopOfRoute(Hop("A", "C"), "r")].keys)
    }

    @Test
    fun `slow trips on a line section are in doubt only if they are clearly slower than the others`() {
        fun doubts(slow: Long) = pathingReport(
            listOf(trip("x", "ABC", step = 900), trip("r", "AC", step = 600), trip("s", "AC", step = slow)),
            "AC",
        ).first.pathingDoubts.keys
        assertEquals(emptySet(), doubts(600 + 180))
        assertEquals(setOf(HopOfRoute(Hop("A", "C"), "s")), doubts(1600))
    }

    @Test
    fun `joinRuns merges neighbouring runs along the same line in the same direction`() {
        assertEquals(
            listOf(LineRun(0, 0, 3), LineRun(0, 3, 1), LineRun(1, 0, 2)),
            joinRuns(listOf(LineRun(0, 0, 1), LineRun(0, 1, 3), LineRun(0, 3, 1), LineRun(1, 0, 1), LineRun(1, 1, 2))),
        )
    }

    @Test
    fun `deriveRoutes finds the paths of main route spans, the coverage of routes and the regional hubs`() {
        val trips = listOf(
            trip("r1", "ABCD", tripDays = 100),
            trip("r1", "BC"),
            trip("r2", "CE"),
            // The primary route span of RB2 runs on too few dates for the network, beyond E to H.
            trip("r2", "CEH", 1, 8, 15, 22, 29, tripDays = 50),
            // All trips of RB3 run on few dates, but its hop is a line section because of RB1.
            trip("r3", "CB", 1, 2),
        )
        val stations = "ABCDEH".map { it.toString() }.associateWith { StationInfo(it, 52.0, 13.0) }
        val routes = mapOf(
            "r1" to RouteInfo("RB1", RouteType(106), "DB"),
            "r2" to RouteInfo("RB2", RouteType(106), null),
            "r3" to RouteInfo("RB3", RouteType(106), null),
        )
        val input = NetworkInput(trips, routes, stations, 0)
        val groups = timedTripGroups(trips)
        val network = deriveNetwork(groups, 10, { it }, SavingLimits())
        assertEquals(listOf("ABC", "CD", "CE"), network.lines.map { it.stations.joinToString("") })
        val networkRoutes = deriveRoutes(input, groups, network, PathFinder(network, SavingLimits(), 5))
        val file = routesFile(networkRoutes, nodeIds(network, stations), RoutesSource(5, network.passSavingSecs))

        assertEquals(listOf(listOf(0, 0, 2, 1, 0, 1), listOf(2, 0, 1), emptyList()), file.routes.coverage)
        assertEquals(listOf(listOf(0, 1, 2, 3), listOf(2, 4, null), listOf(1, 2)), file.mainRouteSpans.stops)
        assertEquals(listOf(listOf(0, 0, 2, 1, 0, 1), null, listOf(0, 1, 2)), file.mainRouteSpans.path)
        assertEquals(listOf(2), file.hubs.node)
        // The hop is part of a main route span; for the trip groups alone, there would be no warning.
        assertEquals(
            listOf(Hop("E", "H") to setOf(WarningKind.UNCONNECTABLE)),
            networkRoutes.paths.sectionDoubts.keys.map { it to networkRoutes.paths.sectionDoubts[it].keys },
        )
        assertEquals(emptyList(), networkRoutes.warnings.map { it.kind })
    }

    @Test
    fun `regularCoverage has the sections used in at least 5 weeks, also if there is a gap`() {
        fun section(line: Int, from: Int) = LineRun(line, from, from + 1)
        val usage = mapOf(
            section(1, 0) to weeks(5, trips = 1),
            section(0, 3) to weeks(7, trips = 2),
            section(0, 0) to weeks(5, trips = 1),
            section(0, 1) to weeks(6, trips = 1),
            // Used on enough days, but not on the same weekday.
            section(0, 2) to weeks(4, trips = 9) + weeks(4, trips = 9, day = 1),
        )
        assertEquals(listOf(LineRun(0, 0, 2), LineRun(0, 3, 4), LineRun(1, 0, 1)), regularCoverage(usage))
        assertEquals(emptyList(), regularCoverage(mapOf(section(0, 0) to weeks(4, trips = 1))))
    }

    @Test
    fun `deriveRoutes counts the trips of all trip groups together for the regular coverage`() {
        val trips = listOf(
            trip("r", "ABCD"),
            // Only together, and by the path of the hop from B to D, these run on 5 Sundays.
            trip("s", "ABD", 1, 8, 15),
            trip("s", "BCD", 22, 29),
        )
        val stations = "ABCD".map { it.toString() }.associateWith { StationInfo(it, 52.0, 13.0) }
        val routes = listOf("r", "s").associateWith { RouteInfo(it, RouteType(106), null) }
        val network = deriveNetwork(timedTripGroups(trips), 10, { it }, SavingLimits())
        assertEquals(listOf("ABCD"), network.lines.map { it.stations.joinToString("") })
        val input = NetworkInput(trips, routes, stations, 0)
        val networkRoutes = deriveRoutes(input, timedTripGroups(trips), network, PathFinder(network, SavingLimits(), 5))
        assertEquals(
            listOf(listOf(LineRun(0, 0, 3)), listOf(LineRun(0, 1, 3))),
            networkRoutes.routes.map {
                it.coverage
            },
        )
    }

    /** The page without the line breaks and indentation between its tags. */
    private fun withoutLayout(page: String) = page.replace(Regex(">\\s+<"), "><")
}
