package streckenauslastung

/** Quotes a CSV field if it needs it. */
internal fun csvField(value: String) =
    if (value.any { it in ",\"\n\r" }) "\"" + value.replace("\"", "\"\"") + "\"" else value
