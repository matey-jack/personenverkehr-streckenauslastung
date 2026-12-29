package streckenauslastung

import java.nio.file.Files
import java.nio.file.Path

/** The [hop] in the trips of all routes with the short name [route], or in those of all routes if it is empty. */
internal data class HopOfRoute(val hop: Hop, val route: String)

/**
 * A row of the manual input file for pathing (see NetworkDerivation.md, "Manual decisions about pathing"): the trips of
 * [route] with the hop between [fromId] and [toId] pass the stations [viaIds] in this order. None of them stands for
 * the line section of the hop.
 */
internal class PathingDecision(
    val fromId: String,
    val fromName: String,
    val toId: String,
    val toName: String,
    val route: String,
    val viaIds: List<String>,
    val viaNames: String,
    val comment: String,
) {
    val key get() = HopOfRoute(hop(fromId, toId), route)
    val isDirect get() = viaIds.isEmpty()
}

/** The value of `via_ids` for the line section of the hop itself. */
internal const val DIRECT = "direct"

/** What separates the names of the stations of a path. */
internal const val PATH_SEPARATOR = " > "

/** The [decisions] of the manual input file for pathing, and the [errors] in it. */
internal class PathingDecisions(val decisions: Map<HopOfRoute, PathingDecision>, val errors: List<String>)

/** Reads the manual input file [file] for pathing; without a file, there are no decisions. */
internal fun readPathingDecisions(file: Path?, stations: Map<String, StationInfo>): PathingDecisions {
    if (file == null || !Files.exists(file)) return PathingDecisions(emptyMap(), emptyList())
    return parsePathingDecisions(Files.readString(file), stations)
}

/**
 * Parses the [text] of the manual input file for pathing and checks it. [stations] gives the names to compare those in
 * the file with.
 *
 * It has one row per hop and route. Input CSV columns, besides those of the ends of the hop (see [readRows]):
 *  - `route`: short name of the route, or empty for all routes with the hop. It has no suffix of a variant ("RB61", not
 *    "RB61a"), because suffixes can change with new data. No agency is needed: routes with the same short name in the
 *    same region belong to one family, and in different regions the ends of the hop tell them apart;
 *  - `via_ids`: the path, as the IDs of one or more stations that it passes, in order from `from` to `to`, separated by
 *    spaces, or [DIRECT] for the line section of the hop itself. An empty one is an error and not taken as a default,
 *    because it could also mean "not decided yet". So is a station that is given twice or is an end of the hop;
 *  - `via_names`: the names of these stations, separated by [PATH_SEPARATOR], as many as there are IDs; empty for
 *    [DIRECT];
 *  - `comment`: optional, the reason for the decision.
 *
 * Two rows for the same hop, in either direction, and the same route are an error.
 */
internal fun parsePathingDecisions(text: String, stations: Map<String, StationInfo>): PathingDecisions {
    val decisions = LinkedHashMap<HopOfRoute, PathingDecision>()
    val errors = readRows(text, listOf("route", "via_ids", "via_names"), stations) {
        val given = field("via_ids").split(" ").filter { it.isNotEmpty() }
        val via = if (given == listOf(DIRECT)) emptyList() else given
        if (given.isEmpty()) error("no via_ids")
        if (via.isNotEmpty()) {
            val names = field("via_names").split(PATH_SEPARATOR.trim()).map { it.trim() }.filter { it.isNotEmpty() }
            if (names.size == via.size) {
                via.zip(names).forEach { (id, name) -> checkName(id, name) }
            } else {
                error("${via.size} via_ids, but ${names.size} via_names")
            }
            val ends = setOf(field("from_id"), field("to_id"))
            if (via.distinct().size < via.size) error("a via station is given twice")
            if (via.any { it in ends }) error("a via station is an end of the hop")
        }
        if (!checkEnds()) return@readRows
        val entry = PathingDecision(
            field("from_id"),
            field("from_name"),
            field("to_id"),
            field("to_name"),
            field("route"),
            via,
            field("via_names"),
            field("comment"),
        )
        if (decisions.putIfAbsent(entry.key, entry) != null) {
            val route = entry.route.ifEmpty { "all routes" }
            error("second row for the hop ${entry.fromId} – ${entry.toId} of $route")
        }
    }
    return PathingDecisions(decisions, errors)
}

/** The manual [decisions] about paths, and the paths that they give in the network of [finder]. */
internal class PathingChoices(val decisions: Map<HopOfRoute, PathingDecision>, private val finder: PathFinder) {
    private val paths = HashMap<HopOfRoute, NetworkPath?>()

    /** The path that [decision] gives, from [Hop.a] to [Hop.b]; null if there is none in the network. */
    fun path(decision: PathingDecision): NetworkPath? = paths.getOrPut(decision.key) {
        val (a, b) = decision.key.hop
        when {
            decision.isDirect -> finder.direct(a, b)
            decision.fromId == a -> finder.pathVia(a, b, decision.viaIds)
            else -> finder.pathVia(a, b, decision.viaIds.reversed())
        }
    }

    /**
     * The row to look at for [hop] in the trips of [route]: its own or that for all routes, also if it is impossible.
     */
    fun row(hop: Hop, route: String): PathingDecision? =
        decisions[HopOfRoute(hop, route)] ?: decisions[HopOfRoute(hop, "")]

    /** The decision that holds for [hop] in the trips of [route]: the first of these two that is possible. */
    fun choice(hop: Hop, route: String): PathingDecision? =
        listOfNotNull(decisions[HopOfRoute(hop, route)], decisions[HopOfRoute(hop, "")]).firstOrNull {
            path(it) != null
        }

    fun without(decision: PathingDecision) = PathingChoices(decisions - decision.key, finder)
}
