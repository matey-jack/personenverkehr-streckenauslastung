plugins {
    kotlin("jvm") version "2.5.0"
    // @Serializable classes for the JSON files of the network (see Network.kt).
    kotlin("plugin.serialization") version "2.5.0"
    // Formatter and linter; `./gradlew ktlintFormat` fixes most findings, `check` runs `ktlintCheck`.
    id("org.jlleitschuh.gradle.ktlint") version "14.2.0"
}

repositories {
    mavenCentral()
}

dependencies {
    implementation("org.duckdb:duckdb_jdbc:2.0.1.0")
    implementation("org.jetbrains.kotlinx:kotlinx-html-jvm:0.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.13.0")

    testImplementation(kotlin("test"))
    testImplementation(platform("org.junit:junit-bom:6.1.3"))
    testImplementation("org.junit.jupiter:junit-jupiter")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

kotlin {
    jvmToolchain(25)
    compilerOptions {
        allWarningsAsErrors.set(true)
        extraWarnings.set(true) // additional checks such as unused variables and redundant code
    }
}

ktlint {
    // Set in gradle/libs.versions.toml, where Dependabot can update it.
    version.set(libs.versions.ktlint)
}

// DuckDB's JDBC driver loads a native library. Since Java 24 that prints a warning unless native
// access is enabled, and future Java releases will block it (https://openjdk.org/jeps/472).
val enableNativeAccess = "--enable-native-access=ALL-UNNAMED"

tasks.test {
    useJUnitPlatform()
    jvmArgs(enableNativeAccess)
}

// Each step of the pipeline is a separately runnable program (see ReadMe.md, "Program architecture").
// Paths are relative to pipeline/; override with -Pgtfs=... / -Pout=... if needed.
fun registerStep(name: String, mainClass: String, description: String, args: () -> List<String>) =
    tasks.register<JavaExec>(name) {
        group = "pipeline"
        this.description = description
        classpath = sourceSets["main"].runtimeClasspath
        this.mainClass.set(mainClass)
        workingDir = rootDir
        maxHeapSize = "4g"
        jvmArgs(enableNativeAccess)
        args(args())
    }

registerStep(
    "filterRail",
    "streckenauslastung.FilterRailKt",
    "Filter the full GTFS data set down to rail routes and write Parquet files.",
) {
    listOf(
        (findProperty("gtfs") ?: "20261109_fahrplaene_gesamtdeutschland_gtfs").toString(),
        (findProperty("out") ?: "data/rail").toString(),
    )
}

registerStep(
    "tripGroups",
    "streckenauslastung.TripGroupsKt",
    "Exploration: group the trips of each rail route by their sequence of stations.",
) {
    listOf(
        (findProperty("rail") ?: "data/rail").toString(),
        (findProperty("out") ?: "data/reports/trip_groups.csv").toString(),
        (findProperty("topOut") ?: "data/reports/trip_groups_top.csv").toString(),
    )
}

registerStep(
    "routeSpans",
    "streckenauslastung.RouteSpansKt",
    "Find the main route spans of each rail route.",
) {
    listOf(
        (findProperty("rail") ?: "data/rail").toString(),
        (findProperty("out") ?: "data/reports/route_spans.csv").toString(),
    )
}

registerStep(
    "hubStations",
    "streckenauslastung.HubStationsKt",
    "Exploration: write an HTML page of the stations where several main route spans start or end.",
) {
    listOf(
        (findProperty("rail") ?: "data/rail").toString(),
        (findProperty("out") ?: "data/reports/hub_stations.html").toString(),
    )
}

registerStep(
    "longDistanceStations",
    "streckenauslastung.LongDistanceStationsKt",
    "Exploration: write an HTML page of the stations with the most long-distance trips.",
) {
    listOf(
        (findProperty("rail") ?: "data/rail").toString(),
        (findProperty("out") ?: "data/reports/long-distance_stations.html").toString(),
        (findProperty("top") ?: "150").toString(),
    )
}

registerStep(
    "routeCounts",
    "streckenauslastung.RouteCountsKt",
    "Exploration: print the numbers of rail routes by short-name prefix, route_type and agency.",
) {
    listOf((findProperty("rail") ?: "data/rail").toString())
}

registerStep(
    "specialRoutes",
    "streckenauslastung.SpecialRoutesKt",
    "Exploration: list the routes with a regional route type, but an unusual name, to find those that are not regional.",
) {
    listOf(
        (findProperty("rail") ?: "data/rail").toString(),
        (findProperty("out") ?: "data/reports/special_routes.csv").toString(),
    )
}

registerStep(
    "network",
    "streckenauslastung.NetworkKt",
    "Derive the regional rail network and the routes on it, write them as JSON, with a report of the warnings.",
) {
    listOf(
        (findProperty("rail") ?: "data/rail").toString(),
        (findProperty("out") ?: "data/network/network.json").toString(),
        (findProperty("routesOut") ?: "data/network/routes.json").toString(),
        (findProperty("reports") ?: "data/reports").toString(),
        (findProperty("lineSectionDecisions") ?: "data/manual/line-section-decisions.csv").toString(),
        (findProperty("pathingDecisions") ?: "data/manual/pathing-decisions.csv").toString(),
        // Empty values stand for the defaults in SavingLimits.kt and Network.kt.
        (findProperty("limits") ?: "").toString(),
        (findProperty("minDates") ?: "").toString(),
        (findProperty("pathCandidates") ?: "").toString(),
    )
}

registerStep(
    "longDistanceSections",
    "streckenauslastung.LongDistanceSectionsKt",
    "Exploration: try out the network derivation on the long-distance trips.",
) {
    listOf(
        (findProperty("rail") ?: "data/rail").toString(),
        (findProperty("reports") ?: "data/reports").toString(),
        // Empty values stand for the default and for all dates.
        (findProperty("minDates") ?: "").toString(),
        (findProperty("from") ?: "").toString(),
        (findProperty("to") ?: "").toString(),
        // Whether trips are compared only with those of the same week.
        (findProperty("byWeek") ?: "true").toString(),
    )
}
