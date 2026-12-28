package streckenauslastung

import kotlinx.html.CommonAttributeGroupFacade

/** The style or script [name] of an HTML report. */
internal fun resource(name: String) = RouteInfo::class.java.getResource(name)!!.readText()

/**
 * Text shown while hovering over the element, without the delay of a `title`. The page needs the style and script
 * `tooltip.css` and `tooltip.js`.
 */
internal var CommonAttributeGroupFacade.tooltip: String
    get() = attributes["data-tooltip"].orEmpty()
    set(text) {
        attributes["data-tooltip"] = text
    }

/** Quotes a CSV field if it needs it. */
internal fun csvField(value: String) =
    if (value.any { it in ",\"\n\r" }) "\"" + value.replace("\"", "\"\"") + "\"" else value
