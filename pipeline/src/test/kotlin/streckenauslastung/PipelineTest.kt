package streckenauslastung

import org.junit.jupiter.api.io.TempDir
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardCopyOption
import java.time.LocalDate
import kotlin.io.path.listDirectoryEntries
import kotlin.io.path.name
import kotlin.io.path.readLines
import kotlin.io.path.readText
import kotlin.io.path.toPath
import kotlin.io.path.writeText
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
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
    fun `routeCounts counts the routes by prefix, type and agency`(@TempDir tmp: Path) {
        filterRail(gtfs, tmp.resolve("rail"))
        val report = routeCounts(tmp.resolve("rail"))
        assertContains(report, "prefix\troute_type\troutes\nRE\t106\t1\n")
        assertContains(report, "prefix\troute_type\tagency\troutes\nRE\t106\tDB Regio\t1\n")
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
        assertEquals(mapOf("R1" to "RE1a"), loadTrips(rail, "r.route_type = 106").routes.mapValues { it.value.name })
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
        val loaded = loadTrips(rail, "true").trips.map { it.stations }
        assertEquals(setOf(listOf("A", "B", "C"), listOf("C", "A")), loaded.toSet())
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
    private fun route(id: String, shortName: String, vararg groups: TripGroup) =
        Route(id, shortName, RouteType(106), groups.toList(), emptyMap())

    @Test
    fun `routes of the type Railway are regional only for the listed agencies`() {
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
    fun `loadTrips leaves out the trips with a missing time`(@TempDir tmp: Path) {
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
        val input = loadTrips(rail, "true")
        assertEquals(1, input.untimed)
        assertEquals(2, input.trips.size)
    }
}
