import { useSignal } from '@preact/signals'
import { useLayoutEffect, useRef } from 'preact/hooks'
import type { ListedRoute } from '../network/routeList.ts'
import type { Viewer } from '../state.ts'

/** Between a route and its tooltip, in pixels. */
const TOOLTIP_OFFSET = 4

interface AgencyTooltip {
  agency: string
  /** In the window, in pixels. */
  left: number
  top: number
}

export function RouteList({ viewer, routes }: { viewer: Viewer; routes: ListedRoute[] }) {
  const tooltip = useSignal<AgencyTooltip | null>(null)
  const list = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = viewer.listScroll
  }, [viewer, viewer.area.value])
  // It can also be selected in the graph.
  const route = viewer.highlightedRoute.value
  const routeSpan = viewer.selectedSpan.value
  const scrolledTo = useRef({ route, routeSpan })
  useLayoutEffect(() => {
    if (scrolledTo.current.route === route && scrolledTo.current.routeSpan === routeSpan) return
    scrolledTo.current = { route, routeSpan }
    const entry = list.current?.querySelector('[aria-pressed="true"]')
    if (!list.current || !entry) return
    const visible = list.current.getBoundingClientRect()
    const { top, bottom } = entry.getBoundingClientRect()
    // In the middle, so that other routes with the same name are visible too.
    if (top < visible.top || bottom > visible.bottom) entry.scrollIntoView({ block: 'center' })
  }, [route, routeSpan])
  const hide = () => {
    tooltip.value = null
  }
  const show = (agency: string | null) => (event: { currentTarget: HTMLElement }) => {
    const { right, top } = event.currentTarget.getBoundingClientRect()
    tooltip.value = agency === null ? null : { agency, left: right + TOOLTIP_OFFSET, top }
  }
  return (
    <nav
      ref={list}
      class="route-list"
      aria-label="Shown routes"
      onScroll={(event) => {
        viewer.listScroll = event.currentTarget.scrollTop
        hide()
      }}
    >
      <ul>
        {routes.map(({ route, name, agency, routeSpans }) => {
          const agencyHandlers = {
            onMouseEnter: show(agency),
            onMouseLeave: hide,
            onFocus: show(agency),
            onBlur: hide,
          }
          const spans = routeSpans.map(({ routeSpan, ends }) => {
            const text = (
              <small key={routeSpan} class={colorClass(viewer, routeSpan)}>
                {ends}
              </small>
            )
            if (viewer.kind === 'regional') return text
            return (
              <button
                key={routeSpan}
                type="button"
                class="route-button"
                aria-pressed={viewer.selectedSpan.value === routeSpan}
                onClick={() => viewer.toggleRouteSpan(routeSpan)}
                {...agencyHandlers}
              >
                {text}
              </button>
            )
          })
          return (
            <li key={route}>
              <button
                type="button"
                class="route-button"
                aria-pressed={viewer.highlightedRoute.value === route && viewer.selectedSpan.value === null}
                onClick={() => viewer.toggleHighlight(route)}
                {...agencyHandlers}
              >
                {name}
                {viewer.kind === 'regional' && spans}
              </button>
              {viewer.kind === 'long-distance' && spans}
            </li>
          )
        })}
      </ul>
      {tooltip.value && (
        <div
          class="tooltip agency"
          role="tooltip"
          style={{ left: `${tooltip.value.left}px`, top: `${tooltip.value.top}px` }}
        >
          {tooltip.value.agency}
        </div>
      )}
    </nav>
  )
}

/** For the color in which the graph shows a route span of the highlighted route. */
function colorClass({ highlight }: Viewer, routeSpan: number) {
  const color = highlight.value?.coloredSpans.indexOf(routeSpan) ?? -1
  return color >= 0 ? `color-${color}` : undefined
}
