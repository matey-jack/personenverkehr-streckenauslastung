import type { Viewer } from './state.ts'
import { InfrastructureMap } from './view/InfrastructureMap.tsx'
import { SearchBox } from './view/SearchBox.tsx'
import { SidePanel } from './view/SidePanel.tsx'

export function App({ viewer }: { viewer: Viewer }) {
  const state = viewer.infrastructure.value
  return (
    <>
      <header>
        <h1>German railway infrastructure</h1>
        {state.status === 'loaded' && <SearchBox viewer={viewer} infrastructure={state.content} />}
      </header>
      <main>
        {state.status === 'loading' && <p>Loading the infrastructure…</p>}
        {state.status === 'failed' && (
          <p class="error" role="alert">
            The infrastructure can't be shown: {state.message}
          </p>
        )}
        {state.status === 'loaded' && (
          <>
            <InfrastructureMap viewer={viewer} infrastructure={state.content} />
            <SidePanel viewer={viewer} infrastructure={state.content} />
          </>
        )}
      </main>
    </>
  )
}
