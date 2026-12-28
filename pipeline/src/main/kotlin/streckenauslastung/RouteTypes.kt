package streckenauslastung

/** The route types of long-distance routes (see spec.md, "Timetable terms"). */
internal val longDistanceRouteTypes = 101..103

/** The agencies whose trains are long-distance ones, although they have a regional route type. */
internal val longDistanceAgencies = setOf("European Sleeper", "WESTbahn")

/** Whether a route is a long-distance one (see spec.md, "Timetable terms"). */
internal fun isLongDistance(type: Int, agency: String?) =
    type in longDistanceRouteTypes || agency in longDistanceAgencies

/** The route types of the regional network (see pipeline/spec.md, "Derivation from regional train data only"). */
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
