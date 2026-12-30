package streckenauslastung

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** How the travel time of a hop compares with that of a path (or hop chain) with stations in between. */
enum class Fit { TOO_FAST, RATHER_FAST, FITS, RATHER_SLOW, TOO_SLOW }

/**
 * The limits for the saving of a hop, which is what it is faster than a path (see NetworkDerivation.md, "Comparing a
 * hop with a path"). `maxSaving` and `clearSaving` are each a share of the travel time of the hop, plus some seconds
 * per station in between, plus fixed seconds. `minSaving` is some seconds per station in between, minus fixed seconds.
 * In all three, the part without the fixed seconds is at most half of the travel time of the path. `maxLoss` is a share
 * of the travel time of the path plus fixed seconds.
 *
 * The defaults here are the only place that sets these values; the steps deriving a network can override them with -Plimits.
 */
@Serializable
class SavingLimits(
    val maxSavingShare: Double = 0.33,
    val maxSavingPerStation: Long = 180,
    val maxSavingSecs: Long = 90,
    val clearSavingShare: Double = 0.15,
    val clearSavingPerStation: Long = 120,
    val clearSavingSecs: Long = 60,
    val minSavingPerStation: Long = 30,
    val minSavingSecs: Long = 90,
    val maxLossShare: Double = 0.33,
    val maxLossSecs: Long = 90,
) {
    init {
        require(
            clearSavingShare <= maxSavingShare && clearSavingPerStation <= maxSavingPerStation &&
                clearSavingSecs <= maxSavingSecs,
        ) { "the values of clearSaving must not be greater than those of maxSaving" }
    }

    /** Compares a hop taking [hopSecs] with a path taking [pathSecs] that has [between] stations in between. */
    fun compare(hopSecs: Long, pathSecs: Long, between: Int): Fit {
        fun upperLimit(share: Double, perStation: Long, secs: Long) =
            minOf(share * hopSecs + perStation * between, pathSecs / 2.0) + secs
        val lowerLimit = minOf(minSavingPerStation * between.toDouble(), pathSecs / 2.0) - minSavingSecs
        val saving = pathSecs - hopSecs
        return when {
            saving > upperLimit(maxSavingShare, maxSavingPerStation, maxSavingSecs) -> Fit.TOO_FAST
            saving > upperLimit(clearSavingShare, clearSavingPerStation, clearSavingSecs) -> Fit.RATHER_FAST
            saving >= lowerLimit -> Fit.FITS
            -saving <= maxLossShare * pathSecs + maxLossSecs -> Fit.RATHER_SLOW
            else -> Fit.TOO_SLOW
        }
    }

    /** A hop taking [hopSecs] is too fast for all paths that take longer than this, however many stations they have. */
    fun longestPossible(hopSecs: Long) = 2 * (hopSecs + maxSavingSecs)

    companion object {
        /** Reads limits like `minSavingSecs=60,maxLossShare=0.5`; those not given have their defaults. */
        fun parse(text: String): SavingLimits {
            val values = text.split(",").filter { it.isNotBlank() }.associate { entry ->
                val (name, value) = entry.split("=").also {
                    require(it.size == 2) { "not of the form name=value: $entry" }
                }
                val number = requireNotNull(value.trim().toBigDecimalOrNull()) { "not a number: $entry" }
                name.trim() to JsonPrimitive(number)
            }
            return Json.decodeFromJsonElement(serializer(), JsonObject(values))
        }
    }
}
