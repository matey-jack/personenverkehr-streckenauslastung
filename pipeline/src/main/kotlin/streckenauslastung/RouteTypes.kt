package streckenauslastung

/**
 * The type of a route: the GTFS route_type [code], and whether the route is one of the "other long-distance" ones,
 * which are known only by their agency (see spec.md, "Details of routes and route spans"). Made by [routeType].
 */
internal data class RouteType(val code: Int, val isOtherLongDistance: Boolean = false) {
    val isLongDistance get() = isOtherLongDistance || code in longDistanceRouteTypes

    /** Routes of type 100 are neither regional nor long-distance. */
    val isRegional get() = !isOtherLongDistance && code in regionalRouteTypes

    /** Null if the code does not occur in the German data. */
    val name get() = if (isOtherLongDistance) "Other Long Distance" else routeTypeNames[code]
}

/** The type of a route with the GTFS route_type [code] of the [agency]. */
internal fun routeType(code: Int, agency: String?) =
    RouteType(code, code !in longDistanceRouteTypes && agency in longDistanceAgencies)

/** Names of the route types occurring in the German data, see `pipeline/Extended GTFS Route Types.md`. */
private val routeTypeNames = mapOf(
    100 to "Railway",
    101 to "High Speed",
    102 to "Long Distance",
    103 to "Inter Regional",
    106 to "Regional",
    109 to "Suburban",
)

/**
 * The codes of the route types that are always long-distance ones (see spec.md, "Details of routes and route spans").
 */
internal val longDistanceRouteTypes = 101..103

/** The agencies whose trains are long-distance ones, although they have a regional route type. */
internal val longDistanceAgencies = setOf("European Sleeper", "WESTbahn")

/** The codes of the route types that regional routes have (see spec.md, "Details of routes and route spans"). */
internal val regionalRouteTypes = listOf(106, 109)

/**
 * The agencies whose trips are left out of the regional network (see pipeline/spec.md, "Derivation from
 * regional train data only").
 */
internal val agenciesOnOwnTracks = setOf("S-Bahn Berlin GmbH", "S-Bahn Hamburg")

/**
 * The agencies whose trains have a regional route type, but are no regional trains (see pipeline/spec.md,
 * "Derivation from regional train data only"): the [longDistanceAgencies] and others. The `specialRoutes` step helps
 * to keep these lists up to date.
 */
internal val agenciesNotRegional = longDistanceAgencies + setOf(
    "Nebenbahn Gaildorf-Untergröningen", // steam specials, one of them Schorndorf – Erfurt
)

/** The foreign agencies whose regional trains are left out, to focus on the German part of the network. */
internal val foreignAgencies = setOf("Ceske Drahy")

/** All agencies left out of the regional network. */
internal val excludedAgencies = agenciesOnOwnTracks + agenciesNotRegional + foreignAgencies
