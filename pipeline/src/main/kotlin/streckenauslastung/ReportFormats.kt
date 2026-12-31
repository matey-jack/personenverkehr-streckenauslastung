package streckenauslastung

/** Quotes a CSV field if it needs it. */
internal fun csvField(value: String) =
    if (value.any { it in ",\"\n\r" }) "\"" + value.replace("\"", "\"\"") + "\"" else value

/** The [fields] of a row of a CSV file that starts in [line]. */
internal class CsvRow(val line: Int, val fields: List<String>)

/** The rows of a CSV file, without empty lines. Quoted fields can contain commas, line breaks and doubled quotes. */
internal fun parseCsv(text: String): List<CsvRow> {
    val rows = ArrayList<CsvRow>()
    var fields = ArrayList<String>()
    val field = StringBuilder()
    var quoted = false
    var line = 1
    var start = 1

    fun endRow() {
        fields += field.toString()
        field.clear()
        if (fields.any { it.isNotBlank() }) rows += CsvRow(start, fields)
        fields = ArrayList()
        start = line
    }
    val content = text.removePrefix("\uFEFF").replace("\r\n", "\n")
    content.forEachIndexed { i, c ->
        if (c == '\n') line++
        when {
            // A quote inside a quoted field is doubled: the first one ends the quoted part, the second one resumes it.
            c == '"' -> {
                if (!quoted && i > 0 && content[i - 1] == '"') field.append(c)
                quoted = !quoted
            }

            quoted -> field.append(c)

            c == ',' -> {
                fields += field.toString()
                field.clear()
            }

            c == '\n' -> endRow()

            else -> field.append(c)
        }
    }
    endRow()
    return rows
}
