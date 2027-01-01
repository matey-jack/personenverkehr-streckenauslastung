import { computed, type Signal, signal } from '@preact/signals'
import type { DetailsFile } from '@streckenauslastung/domain'
import { loadDetails, loadInfrastructure } from './data/load.ts'
import type { Infrastructure } from './data/model.ts'
import { fitInto, type Size } from './geo/fit.ts'
import type { Point } from './geo/project.ts'
import { type Zoom, zoomTo } from './geo/zoom.ts'
import type { Found } from './infrastructure/search.ts'

export type Loading<Content> =
  { status: 'loading' } | { status: 'failed'; message: string } | { status: 'loaded'; content: Content }

/** Around the outermost operational points, in pixels. */
const MARGIN = 24

/** What is shown around an operational point that was searched, in each direction. */
const SURROUNDINGS_KM = 8

/** The state of the infrastructure viewer. */
export class Viewer {
  readonly infrastructure = signal<Loading<Infrastructure>>({ status: 'loading' })

  /** Null until a line section is selected for the first time, because they are large. */
  readonly details = signal<Loading<DetailsFile> | null>(null)

  /** Of the map, in pixels. Null until it is measured. */
  readonly size = signal<Size | null>(null)

  /** The transform with which all of Germany fills the map. */
  readonly fitted = computed(() => {
    const state = this.infrastructure.value
    return state.status === 'loaded' && this.size.value ? fitInto(state.content.corners, this.size.value, MARGIN) : null
  })

  /** Null as long as all of Germany is fitted into the map. */
  readonly zoom = signal<Zoom | null>(null)

  /** The line section that the side panel is about. */
  readonly selectedSection = signal<number | null>(null)

  /** What was chosen in the search box. */
  readonly found = signal<Found | null>(null)

  /** The number of the line of the selected line section, or the one that was searched. */
  readonly highlightedLine = computed(() => {
    const state = this.infrastructure.value
    const section = this.selectedSection.value
    if (state.status === 'loaded' && section !== null) return state.content.sections[section].lineId
    const found = this.found.value
    return found && 'line' in found ? found.line : null
  })

  load() {
    return loadInto(this.infrastructure, loadInfrastructure)
  }

  /** Loads the details if they aren't loaded yet. After a failure, this tries again. */
  async select(section: number) {
    this.selectedSection.value = section
    this.found.value = null
    const status = this.details.value?.status
    if (status !== 'loading' && status !== 'loaded') await loadInto(this.details, loadDetails)
  }

  /** Nothing is selected or highlighted any more. */
  clear() {
    this.selectedSection.value = null
    this.found.value = null
  }

  /** Moves the map to an operational point or a line and marks it. */
  show(found: Found) {
    this.clear()
    this.found.value = found
    const state = this.infrastructure.value
    if (state.status !== 'loaded' || !this.fitted.value || !this.size.value) return
    this.zoom.value = zoomTo(this.fitted.value, areaOf(state.content, found), this.size.value, MARGIN)
  }
}

function areaOf({ points, sections, lines }: Infrastructure, found: Found): Point[] {
  if ('line' in found) {
    return (lines.get(found.line) ?? []).flatMap((i) => [
      points[sections[i].start].position,
      points[sections[i].end].position,
    ])
  }
  const { x, y } = points[found.point].position
  return [
    { x: x - SURROUNDINGS_KM, y: y - SURROUNDINGS_KM },
    { x: x + SURROUNDINGS_KM, y: y + SURROUNDINGS_KM },
  ]
}

async function loadInto<Content>(target: Signal<Loading<Content> | null>, load: () => Promise<Content>) {
  target.value = { status: 'loading' }
  try {
    target.value = { status: 'loaded', content: await load() }
  } catch (error) {
    console.error(error)
    target.value = { status: 'failed', message: error instanceof Error ? error.message : String(error) }
  }
}

export const viewer = new Viewer()
