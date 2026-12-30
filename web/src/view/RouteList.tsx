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
        {routes.map(({ route, name, agency, routeSpans }) => (
          <li key={route}>
            <button
              type="button"
              class="route-button"
              aria-pressed={viewer.highlightedRoute.value === route}
              onClick={() => viewer.toggleHighlight(route)}
              onMouseEnter={show(agency)}
              onMouseLeave={hide}
              onFocus={show(agency)}
              onBlur={hide}
            >
              {name}
              {routeSpans.map(({ routeSpan, ends }) => (
                <small key={routeSpan} class={colorClass(viewer, routeSpan)}>
                  {ends}
                </small>
              ))}
            </button>
          </li>
        ))}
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
