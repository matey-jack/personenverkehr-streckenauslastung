import type { ListedRoute } from '../network/routeList.ts'
import { highlightedRoute, toggleHighlight } from '../state.ts'

export function RouteList({ routes }: { routes: ListedRoute[] }) {
  return (
    <nav class="route-list" aria-label="Shown routes">
      <ul>
        {routes.map(({ route, shortName, ends }) => (
          <li key={route}>
            <button
              type="button"
              class="route-button"
              aria-pressed={highlightedRoute.value === route}
              onClick={() => toggleHighlight(route)}
            >
              {shortName}
              {ends.map((pair) => (
                <small key={pair}>{pair}</small>
              ))}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
