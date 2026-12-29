package streckenauslastung

/**
 * The type of a route: the GTFS route_type [code], and whether the route is one of the "other long-distance" or "other
 * regional" ones, which are known only by their agency (see RoutesAndHubs.md, "Regional and long-distance routes").
 * It [isUnknownRailway] if it has the type "Railway" and its agency is neither one of the [regionalRailwayAgencies] nor
 * one of the [otherRailwayAgencies], so that we don't know whether it is regional. Made by [routeType].
 */
internal data class RouteType(
    val code: Int,
    val isOtherLongDistance: Boolean = false,
    val isOtherRegional: Boolean = false,
    val isUnknownRailway: Boolean = false,
) {
    val isLongDistance get() = isOtherLongDistance || code in longDistanceRouteTypes

    /** Routes of the type "Railway" are regional only if they are "other regional" ones, and never long-distance. */
    val isRegional get() = isOtherRegional || (!isOtherLongDistance && code in regionalRouteTypes)

    /** Null if the code does not occur in the German data. */
    val name
        get() = when {
            isOtherLongDistance -> "Other Long Distance"
            isOtherRegional -> "Other Regional"
            else -> routeTypeNames[code]
        }
}

/** The type of a route with the GTFS route_type [code] of the [agency]. */
internal fun routeType(code: Int, agency: String?) = RouteType(
    code,
    isOtherLongDistance = code !in longDistanceRouteTypes && agency in longDistanceAgencies,
    isOtherRegional = code == RAILWAY_ROUTE_TYPE && agency in regionalRailwayAgencies,
    isUnknownRailway = code == RAILWAY_ROUTE_TYPE && agency !in regionalRailwayAgencies + otherRailwayAgencies,
)

/** Names of the route types occurring in the German data, see `ExtendedGtfsRouteTypes.md`. */
private val routeTypeNames = mapOf(
    RAILWAY_ROUTE_TYPE to "Railway",
    101 to "High Speed",
    102 to "Long Distance",
    103 to "Inter Regional",
    106 to "Regional",
    109 to "Suburban",
)

/**
 * The codes of the route types that are always long-distance ones (see RoutesAndHubs.md, "Regional and long-distance
 * routes").
 */
internal val longDistanceRouteTypes = 101..103

/** The agencies whose trains are long-distance ones, although they have a regional route type. */
internal val longDistanceAgencies = setOf("European Sleeper", "WESTbahn")

/**
 * The codes of the route types that regional routes have (see RoutesAndHubs.md, "Regional and long-distance routes").
 */
internal val regionalRouteTypes = listOf(106, 109)

/** The code of the general route type "Railway", which only the agency tells more about. */
internal const val RAILWAY_ROUTE_TYPE = 100

/**
 * The agencies whose routes of the type "Railway" are regional ones (see GtfsData.md, "Route type 100 is a mixed bag").
 * The names are as in the data, with the double space. Two of them end with a "1" there, which looks like an accident, so
 * they are also listed without it, in case a later timetable has them that way.
 */
internal val regionalRailwayAgencies = setOf(
    "NE-Zug (VVS)", // RB46, RB47, RB61 and RB65 around Stuttgart
    "DB-Zug  (nicht VVS)1", // RB64 Kirchheim (T) – Oberlenningen
    "DB-Zug  (nicht VVS)",
    "Chemnitzer Modell1", // the tram-trains C11, C13, C14 and C15
    "Chemnitzer Modell",
    "Regionale ö. Bahn der Stadt Pfullendorf", // RB54 Aulendorf – Pfullendorf
    "Wendelsteinbahn",
)

/**
 * The agencies whose routes of the type "Railway" are neither regional nor long-distance ones (see GtfsData.md, "Route
 * type 100 is a mixed bag"). They are listed so that the `network` step can report the agencies that are new in a
 * timetable.
 */
internal val otherRailwayAgencies = setOf(
    // Foreign trains, left out for the same reason as those of the [foreignAgencies].
    "CD", // Ceske Drahy under another name
    "Trilex", // L24 Liberec – Doksy, entirely in Czechia
    // The same trains as those of "SDG Sächsische Dampfeisenbahngesellschaft mbH", which have a regional route type.
    "DB-Nahverkehr",
    // Museum railways that run on one or two days.
    "Museumsbahn (GES)",
    "Chemnitztalbahn",
    // Buses.
    "Privatunternehmer-Bus (VVS)",
    "Regionalbuslinien",
    "Busverkehr-Rhein-Neckar",
    "Bus SEV, nur Abellio, DB Regio, Go-Ahead",
)

/**
 * The agencies whose trips are left out of the regional network (see NetworkDerivation.md, "The regional network").
 */
internal val agenciesOnOwnTracks = setOf("S-Bahn Berlin GmbH", "S-Bahn Hamburg")

/**
 * The agencies whose trains have a regional route type, but are no regional trains (see NetworkDerivation.md, "The
 * regional network"): the [longDistanceAgencies] and others. The `specialRoutes` step helps to keep these lists up to
 * date.
 */
internal val agenciesNotRegional = longDistanceAgencies + setOf(
    "Nebenbahn Gaildorf-Untergröningen", // steam specials, one of them Schorndorf – Erfurt
)

/** The foreign agencies whose regional trains are left out, to focus on the German part of the network. */
internal val foreignAgencies = setOf("Ceske Drahy")

/** All agencies left out of the regional network. */
internal val excludedAgencies = agenciesOnOwnTracks + agenciesNotRegional + foreignAgencies
