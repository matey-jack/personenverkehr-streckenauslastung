import { type ReadonlySignal, signal } from '@preact/signals'
import type { Point } from '../geo/project.ts'

/** How long the tooltip stays after the mouse has left, in milliseconds. */
export const LEAVE_DELAY = 1000

/** An operational point, or a group of parallel line sections, by its index. */
export type Place = { point: number } | { bundle: number }

export interface ShownTooltip {
  place: Place
  /** Where the mouse was on the map when it reached the place, in pixels. */
  mouse: Point
}

/** Which place on the map the tooltip is about, and for how long. */
export class TooltipState {
  readonly #shown = signal<ShownTooltip | null>(null)
  /** Whether the mouse is over the place. As long as it is, the tooltip stays. */
  #isInside = false
  #timer: ReturnType<typeof setTimeout> | undefined

  get shown(): ReadonlySignal<ShownTooltip | null> {
    return this.#shown
  }

  /** The mouse is over a place. The tooltip doesn't follow the mouse within it. */
  hover(place: Place, mouse: Point) {
    if (this.#isAbout(place)) this.#keep()
    else this.#show(place, mouse)
  }

  /** The mouse is not over the place any more. */
  leave() {
    if (!this.#isInside) return // Else each movement would prolong it.
    this.#isInside = false
    this.#timer = setTimeout(() => this.hide(), LEAVE_DELAY)
  }

  hide() {
    clearTimeout(this.#timer)
    this.#isInside = false
    this.#shown.value = null
  }

  #keep() {
    clearTimeout(this.#timer)
    this.#isInside = true
  }

  #show(place: Place, mouse: Point) {
    this.#keep()
    this.#shown.value = { place, mouse }
  }

  #isAbout(place: Place) {
    const shown = this.#shown.peek()?.place
    if (!shown) return false
    if ('point' in shown) return 'point' in place && shown.point === place.point
    return 'bundle' in place && shown.bundle === place.bundle
  }
}
