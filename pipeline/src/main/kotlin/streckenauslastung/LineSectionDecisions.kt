package streckenauslastung

import java.nio.file.Files
import java.nio.file.Path
import java.text.Normalizer

/**
 * What the manual input file for line sections can decide about a hop (see NetworkDerivation.md, "Manual decisions
 * about line sections").
 */
internal enum class Decision(val label: String) {
    /** The hop is a line section. */
    SECTION("section"),

    /** The hop is no line section; its trips run along those of other hops. */
    NO_SECTION("no-section"),

    /** The trips with the hop are left out. */
    IGNORE("ignore"),
}

/** A row of the manual input file for line sections: the [decision] about the hop between [fromId] and [toId]. */
internal class LineSectionDecision(
    val fromId: String,
    val fromName: String,
    val toId: String,
    val toName: String,
    val decision: Decision,
    val comment: String,
) {
    val hop get() = hop(fromId, toId)
}

/** The [decisions] of the manual input file for line sections by hop, and the [errors] in it. */
internal class LineSectionDecisions(val decisions: Map<Hop, LineSectionDecision>, val errors: List<String>)

/** Reads the manual input file [file] for line sections; without a file, there are no decisions. */
internal fun readLineSectionDecisions(file: Path?, stations: Map<String, StationInfo>): LineSectionDecisions {
    if (file == null || !Files.exists(file)) return LineSectionDecisions(emptyMap(), emptyList())
    return parseLineSectionDecisions(Files.readString(file), stations)
}

/**
 * Parses the [text] of the manual input file for line sections and checks it. [stations] gives the names to compare
 * those in the file with.
 *
 * It has one row per hop. Input CSV columns, besides those of the ends of the hop (see [readRows]):
 *  - `decision`: the label of a [Decision]. An empty one is an error and not taken as a default, because it could also
 *    mean "not decided yet";
 *  - `comment`: optional, the reason for the decision.
 *
 * There is no column for a route, because a line section exists for all routes or for none. Two rows for the same hop,
 * in either direction, are an error.
 */
internal fun parseLineSectionDecisions(text: String, stations: Map<String, StationInfo>): LineSectionDecisions {
    val decisions = LinkedHashMap<Hop, LineSectionDecision>()
    val errors = readRows(text, listOf("decision"), stations) {
        val (fromId, toId) = field("from_id") to field("to_id")
        val label = field("decision")
        val decision = Decision.entries.find { it.label == label }
        if (decision == null) {
            val allowed = Decision.entries.joinToString { it.label }
            error(if (label.isEmpty()) "no decision" else "unknown decision \"$label\", expected one of: $allowed")
        }
        if (!checkEnds()) return@readRows
        // Rows with other mistakes are kept here as well, so that a second row for their hop is still found.
        val entry = LineSectionDecision(
            fromId,
            field("from_name"),
            toId,
            field("to_name"),
            decision ?: Decision.NO_SECTION,
            field("comment"),
        )
        if (decisions.putIfAbsent(entry.hop, entry) != null) error("second row for the hop $fromId – $toId")
    }
    return LineSectionDecisions(decisions, errors)
}

/**
 * A row of a manual input file, whose fields are found by the names in the [header]; mistakes are added to [errors].
 */
internal class InputRow(
    private val row: CsvRow,
    private val header: List<String>,
    private val stations: Map<String, StationInfo>,
    private val errors: MutableList<String>,
) {
    fun field(column: String) = row.fields.getOrNull(header.indexOf(column)).orEmpty().trim()

    fun error(message: String) {
        errors += "line ${row.line}: $message"
    }

    /** Checks that [name] can be that of the station [id], if the data has it. */
    fun checkName(id: String, name: String) {
        val actual = stations[id]?.name ?: return
        if (!namesAgree(name, actual)) error("the name of $id is \"$actual\", not \"$name\"")
    }

    /** Checks the two ends of the hop and returns whether they make up one. */
    fun checkEnds(): Boolean {
        val (fromId, toId) = field("from_id") to field("to_id")
        checkName(fromId, field("from_name"))
        checkName(toId, field("to_name"))
        if (fromId.isNotEmpty() && toId.isNotEmpty() && fromId != toId) return true
        error("a hop needs two different station IDs")
        return false
    }
}

/**
 * Reads each row of a manual input file with [read], and returns the errors in it (see NetworkDerivation.md, "Checks
 * when reading the input files").
 *
 * The columns are found by their names in the header. Besides the given [columns], the file must have those of the two
 * ends of a hop, which can be given in either order, as a hop has no direction:
 *  - `from_id`, `from_name`: one end, by its station ID and user-facing name, as resolved by `Preprocessing.kt`;
 *  - `to_id`, `to_name`: the other end.
 *
 * All other columns and any fields after the last column are ignored, so that whole rows of a report can be copied. An
 * ID that is not in the data is no error, because new data can cause it, and it has no name to compare with.
 */
internal fun readRows(
    text: String,
    columns: List<String>,
    stations: Map<String, StationInfo>,
    read: InputRow.() -> Unit,
): List<String> {
    val rows = parseCsv(text)
    val header = rows.firstOrNull()?.fields.orEmpty().map { it.trim() }
    val missing = listOf("from_id", "from_name", "to_id", "to_name") + columns - header.toSet()
    if (missing.isNotEmpty()) return listOf("missing columns: ${missing.joinToString()}")
    val errors = ArrayList<String>()
    for (row in rows.drop(1)) InputRow(row, header, stations, errors).read()
    return errors
}

/**
 * Whether two names can belong to the same station: all words of one are in the other, without regard to case,
 * punctuation, accents and additions like "Bahnhof". "Hbf" is no such addition, as it tells stations of a town apart.
 */
internal fun namesAgree(a: String, b: String): Boolean {
    val (wordsA, wordsB) = nameWords(a) to nameWords(b)
    if (wordsA.isEmpty() || wordsB.isEmpty()) return a.trim().equals(b.trim(), ignoreCase = true)
    return wordsA.containsAll(wordsB) || wordsB.containsAll(wordsA)
}

private fun nameWords(name: String): Set<String> = Normalizer.normalize(name.lowercase(), Normalizer.Form.NFD)
    .replace(Regex("\\p{M}"), "")
    .replace("ß", "ss")
    .replace("hauptbahnhof", "hbf")
    .split(Regex("[^\\p{L}\\p{N}]+"))
    .map { it.removeSuffix("bahnhof") }
    .filterTo(HashSet()) { it.isNotEmpty() && it != "bf" && it != "bhf" }
