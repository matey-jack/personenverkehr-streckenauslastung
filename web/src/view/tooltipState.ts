import { type ReadonlySignal, signal } from '@preact/signals'
import type { Point } from '../geo/project.ts'
import type { Place } from '../network/highlight.ts'

/** How long the tooltip stays after the mouse has left, so that the mouse can get to it, in milliseconds. */
export const LEAVE_DELAY = 1000

/** How long the tooltip stays at least after a click, in milliseconds. */
export const STICK_TIME = 5000

export interface ShownTooltip {
  place: Place
  /** Where the mouse was in the graph when it reached the place, in pixels. */
  mouse: Point
}

/** Which place in the graph the tooltip is about, and for how long. */
export class TooltipState {
  readonly #shown = signal<ShownTooltip | null>(null)
  /** Whether the mouse is over the place or the tooltip. As long as it is, the tooltip stays. */
  #isInside = false
  #stuckUntil = 0
  #timer: ReturnType<typeof setTimeout> | undefined

  get shown(): ReadonlySignal<ShownTooltip | null> {
    return this.#shown
  }

  /** The mouse is over a place. The tooltip doesn't follow the mouse within it, or the mouse could never reach it. */
  hover(place: Place, mouse: Point) {
    if (this.#isAbout(place)) this.keep()
    else if (Date.now() < this.#stuckUntil) this.leave()
    else this.#show(place, mouse)
  }

  /** The place was clicked. */
  stick(place: Place, mouse: Point) {
    if (this.#isAbout(place)) this.keep()
    else this.#show(place, mouse)
    this.#stuckUntil = Date.now() + STICK_TIME
  }

  /** The mouse is over the tooltip. */
  keep() {
    clearTimeout(this.#timer)
    this.#isInside = true
  }

  /** The mouse is neither over the place nor over the tooltip. */
  leave() {
    if (!this.#isInside) return // Else each movement would prolong it.
    this.#isInside = false
    this.#timer = setTimeout(() => this.hide(), Math.max(LEAVE_DELAY, this.#stuckUntil - Date.now()))
  }

  hide() {
    clearTimeout(this.#timer)
    this.#isInside = false
    this.#stuckUntil = 0
    this.#shown.value = null
  }

  #show(place: Place, mouse: Point) {
    this.keep()
    this.#shown.value = { place, mouse }
  }

  #isAbout(place: Place) {
    const shown = this.#shown.peek()?.place
    if (!shown) return false
    if ('node' in shown || 'node' in place) return 'node' in shown && 'node' in place && shown.node === place.node
    const { line, from, to } = shown.sections
    return line === place.sections.line && from === place.sections.from && to === place.sections.to
  }
}
