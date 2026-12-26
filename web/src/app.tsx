import { loading, selectedHubs, shown } from './state.ts'
import { HubPills } from './view/HubPills.tsx'
import { HubSearch } from './view/HubSearch.tsx'
import { NetworkGraph } from './view/NetworkGraph.tsx'

export function App() {
  const state = loading.value
  const network = state.status === 'loaded' ? state.network : null
  return (
    <>
      <header>
        <h1>Regional network</h1>
        {network &&
          (selectedHubs.value.length === 0 ? <HubSearch network={network} /> : <HubPills network={network} />)}
      </header>
      <main>
        {state.status === 'loading' && <p>Loading the network…</p>}
        {state.status === 'failed' && (
          <p class="error" role="alert">
            The network can't be shown: {state.message}
          </p>
        )}
        {network && shown.value && <NetworkGraph network={network} shown={shown.value} />}
      </main>
    </>
  )
}
