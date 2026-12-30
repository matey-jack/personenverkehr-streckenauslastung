import { currentViewer } from './state.ts'
import { AreaChoice } from './view/AreaChoice.tsx'
import { HubPills } from './view/HubPills.tsx'
import { HubSearch } from './view/HubSearch.tsx'
import { NetworkGraph } from './view/NetworkGraph.tsx'
import { NETWORK_TITLES, NetworkMenu } from './view/NetworkMenu.tsx'
import { RouteList } from './view/RouteList.tsx'

export function App() {
  const viewer = currentViewer.value
  const { kind, selectedHubs, selection, shownRoutes, highlight, highlightBehind } = viewer
  const state = viewer.loading.value
  const network = state.status === 'loaded' ? state.network : null
  return (
    <>
      <header>
        <NetworkMenu />
        <h1>{NETWORK_TITLES[kind]}</h1>
        {network &&
          kind === 'regional' &&
          (selectedHubs.value.length === 0 ? (
            <HubSearch viewer={viewer} network={network} />
          ) : (
            <HubPills viewer={viewer} network={network} />
          ))}
      </header>
      <main>
        {state.status === 'loading' && <p>Loading the network…</p>}
        {state.status === 'failed' && (
          <p class="error" role="alert">
            The network can't be shown: {state.message}
          </p>
        )}
        {selection.value && (
          // The key keeps elements and tooltips of one network from being reused for the other.
          <div class="viewer" key={kind}>
            <div class={`sidebar ${kind}`}>
              {kind === 'long-distance' && <AreaChoice viewer={viewer} />}
              <RouteList viewer={viewer} routes={shownRoutes.value} />
            </div>
            <NetworkGraph
              viewer={viewer}
              {...selection.value}
              highlight={highlight.value}
              highlightBehind={highlightBehind.value}
            />
          </div>
        )}
      </main>
    </>
  )
}
