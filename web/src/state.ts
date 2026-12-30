import { computed, signal } from '@preact/signals'
import { loadNetwork } from './data/load.ts'
import type { Network, NetworkKind, Run } from './data/model.ts'
import type { Zoom } from './geo/zoom.ts'
import { type Highlight, highlightRoute } from './network/highlight.ts'
import { listRoutes } from './network/routeList.ts'
import { routeSpanOn } from './network/routesOn.ts'
import { connectedRoutes, selectGermany, selectNetwork } from './network/select.ts'

type Loading = { status: 'loading' } | { status: 'failed'; message: string } | { status: 'loaded'; network: Network }

/** How much of the long-distance network is shown. */
export type Area = 'germany' | 'entire'

/** An entry of the list: a route with all its route spans, or a single one of them. */
export interface ListEntry {
  route: number
  routeSpan: number | null
}

/** The state of the viewer of one network. It is kept while the other network is shown. */
export class Viewer {
  readonly kind: NetworkKind
  readonly loading = signal<Loading>({ status: 'loading' })
  /** Whether loading has begun and has not failed since. */
  #requested = false

  /**
   * The nodes of the selected hub stations, in the order in which they were selected. Always empty for the long-distance
   * network, which is shown without selecting any.
   */
  readonly selectedHubs = signal<number[]>([])

  /** Only for the long-distance network. To change it, use `showArea`. */
  readonly area = signal<Area>('germany')

  /**
   * What is shown of the network, and the network with only the routes and route spans that can be shown; null as long as
   * it isn't loaded or no hub station is selected where that is needed.
   */
  readonly selection = computed(() => {
    if (this.loading.value.status !== 'loaded') return null
    const { network } = this.loading.value
    if (this.kind === 'long-distance') {
      if (this.area.value === 'germany') return selectGermany(network)
      return { network, shown: selectNetwork(network, [...network.routes.keys()]) }
    }
    const hubs = this.selectedHubs.value
    return hubs.length > 0 ? { network, shown: selectNetwork(network, connectedRoutes(network, hubs), hubs) } : null
  })

  /** The shown routes, in the order of the list. */
  readonly shownRoutes = computed(() =>
    this.selection.value ? listRoutes(this.selection.value.network, this.selection.value.shown.routes) : [],
  )

  /** Always one of the shown routes, or null. */
  readonly highlightedRoute = signal<number | null>(null)

  /** The route span clicked last, if the highlighted route wasn't clicked since. It may not be shown any more. */
  readonly #clickedSpan = signal<number | null>(null)

  /**
   * The selected route span of the highlighted route: the one clicked, or the only one. Null if all of them are
   * highlighted, as always in the regional network.
   */
  readonly selectedSpan = computed(() => {
    const route = this.highlightedRoute.value
    return route === null ? null : this.#spanSelectedBy({ route, routeSpan: this.#clickedSpan.value })
  })

  /** The entry of the list that the mouse or the keyboard focus is on. */
  readonly hovered = signal<ListEntry | null>(null)

  /** Of the route or route span that was clicked. */
  readonly selectedHighlight = computed(() => {
    const route = this.highlightedRoute.value
    return route === null ? null : this.#highlightOf(route, this.selectedSpan.value)
  })

  readonly #hoveredHighlight = computed(() => {
    const hovered = this.hovered.value
    if (!hovered) return null
    const routeSpan = this.#spanSelectedBy(hovered)
    const isSelected = hovered.route === this.highlightedRoute.value && routeSpan === this.selectedSpan.value
    return isSelected ? null : this.#highlightOf(hovered.route, routeSpan)
  })

  /** What to show as highlighted: what is hovered over in the list, else what was clicked. */
  readonly highlight = computed(() => this.#hoveredHighlight.value ?? this.selectedHighlight.value)

  /** What was clicked, as long as something else is highlighted by hovering over it. */
  readonly highlightBehind = computed(() => (this.#hoveredHighlight.value ? this.selectedHighlight.value : null))

  /** Null as long as the drawing is fitted, which it is again whenever the selected hub stations or the area change. */
  readonly zoom = signal<Zoom | null>(null)

  /** How far the list of routes is scrolled, in pixels. Not a signal: it is only read when the list is shown again. */
  listScroll = 0

  constructor(kind: NetworkKind) {
    this.kind = kind
  }

  /** Loads the network if it isn't loaded yet. After a failure, this tries again. */
  async load() {
    if (this.#requested) return
    this.#requested = true
    this.loading.value = { status: 'loading' }
    try {
      this.loading.value = { status: 'loaded', network: await loadNetwork(this.kind) }
    } catch (error) {
      console.error(error)
      this.loading.value = { status: 'failed', message: error instanceof Error ? error.message : String(error) }
      this.#requested = false
    }
  }

  addHub(node: number) {
    if (this.selectedHubs.value.includes(node)) return
    this.selectedHubs.value = [...this.selectedHubs.value, node]
    this.zoom.value = null
  }

  removeHub(node: number) {
    this.selectedHubs.value = this.selectedHubs.value.filter((hub) => hub !== node)
    this.#dropHiddenHighlight()
    this.zoom.value = null
  }

  clearHubs() {
    this.selectedHubs.value = []
    this.zoom.value = null
    this.highlightedRoute.value = null
  }

  showArea(area: Area) {
    if (this.area.value === area) return
    this.area.value = area
    this.#dropHiddenHighlight()
    this.zoom.value = null
    this.listScroll = 0
  }

  #highlightOf(route: number, routeSpan: number | null): Highlight | null {
    if (!this.selection.value) return null
    const { network, shown } = this.selection.value
    return highlightRoute(network, route, shown.ranges, routeSpan)
  }

  /** The route span selected by clicking an entry of the list, see `selectedSpan`. */
  #spanSelectedBy({ route, routeSpan }: ListEntry) {
    if (this.kind === 'regional' || !this.selection.value) return null
    const { routeSpans } = this.selection.value.network.routes[route]
    if (routeSpans.length === 1) return routeSpans[0]
    return routeSpans.find((span) => span === routeSpan) ?? null
  }

  #dropHiddenHighlight() {
    if (!this.shownRoutes.value.some(({ route }) => route === this.highlightedRoute.value)) {
      this.highlightedRoute.value = null
    }
  }

  /** Highlights all route spans of the route, or nothing if they are already. */
  toggleHighlight(route: number) {
    const isWhole =
      this.selectedSpan.value === null || this.selection.value?.network.routes[route].routeSpans.length === 1
    this.highlightedRoute.value = this.highlightedRoute.value === route && isWhole ? null : route
    this.#clickedSpan.value = null
  }

  /** Selects a route span of the long-distance network, or nothing if it is already selected. */
  toggleRouteSpan(routeSpan: number) {
    if (!this.selection.value) return
    const isSelected = this.selectedSpan.value === routeSpan
    this.highlightedRoute.value = isSelected ? null : this.selection.value.network.routeSpans[routeSpan].route
    this.#clickedSpan.value = isSelected ? null : routeSpan
  }

  /** Whether `toggleRouteOn` would select nothing. */
  isSelectedOn(route: number, sections: Run) {
    const routeSpan = this.#routeSpanOn(route, sections)
    return routeSpan === null ? this.highlightedRoute.value === route : this.selectedSpan.value === routeSpan
  }

  /**
   * Like clicking a shown route in the list, but for one running on some line sections: in the long-distance network,
   * this selects its route span there.
   */
  toggleRouteOn(route: number, sections: Run) {
    const routeSpan = this.#routeSpanOn(route, sections)
    if (routeSpan === null) this.toggleHighlight(route)
    else this.toggleRouteSpan(routeSpan)
  }

  /** Null if the route is highlighted as a whole. */
  #routeSpanOn(route: number, sections: Run) {
    if (this.kind === 'regional' || !this.selection.value) return null
    return routeSpanOn(this.selection.value.network, route, sections)
  }
}

const viewers: Record<NetworkKind, Viewer> = {
  regional: new Viewer('regional'),
  'long-distance': new Viewer('long-distance'),
}

/** The viewer of the network that is shown. */
export const currentViewer = signal(viewers.regional)

/** Switches to a network, which is loaded when it is first shown. */
export function showNetwork(kind: NetworkKind) {
  currentViewer.value = viewers[kind]
  return viewers[kind].load()
}
