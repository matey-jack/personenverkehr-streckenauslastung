import type { RegionalNetwork } from './data/model.ts'
import { loading } from './state.ts'

export function App() {
  return (
    <>
      <header>
        <h1>Regional network</h1>
      </header>
      <main>
        <Content />
      </main>
    </>
  )
}

function Content() {
  const state = loading.value
  switch (state.status) {
    case 'loading':
      return <p>Loading the network…</p>
    case 'failed':
      return (
        <p class="error" role="alert">
          The network can't be shown: {state.message}
        </p>
      )
    case 'loaded':
      return <Counts network={state.network} />
  }
}

function Counts({ network }: { network: RegionalNetwork }) {
  const counts = {
    Nodes: network.nodes.length,
    Lines: network.lines.length,
    Routes: network.routes.length,
    'Route cores': network.routeCores.length,
    'Hub stations': network.hubs.length,
  }
  return (
    <dl>
      {Object.entries(counts).map(([label, count]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{count}</dd>
        </div>
      ))}
    </dl>
  )
}
