import { useSignal } from '@preact/signals'
import type { ListedRoute } from '../network/routeList.ts'
import { highlightedRoute, toggleHighlight } from '../state.ts'

/** Between a route and its tooltip, in pixels. */
const TOOLTIP_OFFSET = 4

interface AgencyTooltip {
  agency: string
  /** In the window, in pixels. */
  left: number
  top: number
}

export function RouteList({ routes }: { routes: ListedRoute[] }) {
  const tooltip = useSignal<AgencyTooltip | null>(null)
  const hide = () => {
    tooltip.value = null
  }
  const show = (agency: string | null) => (event: { currentTarget: HTMLElement }) => {
    const { right, top } = event.currentTarget.getBoundingClientRect()
    tooltip.value = agency === null ? null : { agency, left: right + TOOLTIP_OFFSET, top }
  }
  return (
    <nav class="route-list" aria-label="Shown routes" onScroll={hide}>
      <ul>
        {routes.map(({ route, shortName, agency, ends }) => (
          <li key={route}>
            <button
              type="button"
              class="route-button"
              aria-pressed={highlightedRoute.value === route}
              onClick={() => toggleHighlight(route)}
              onMouseEnter={show(agency)}
              onMouseLeave={hide}
              onFocus={show(agency)}
              onBlur={hide}
            >
              {shortName}
              {ends.map((pair) => (
                <small key={pair}>{pair}</small>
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
