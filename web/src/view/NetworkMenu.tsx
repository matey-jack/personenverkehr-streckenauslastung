import type { NetworkKind } from '../data/model.ts'
import { currentViewer, showNetwork } from '../state.ts'

export const NETWORK_TITLES: Record<NetworkKind, string> = {
  regional: 'Regional network',
  'long-distance': 'Long-distance network',
}

const KINDS: NetworkKind[] = ['regional', 'long-distance']

/** The burger menu that switches between the networks. As a popover, the browser opens and closes it. */
export function NetworkMenu() {
  return (
    <nav aria-label="Networks">
      <button type="button" class="menu-button" aria-label="Choose the network" popovertarget="network-menu">
        ☰
      </button>
      <div id="network-menu" class="network-menu" popover="auto">
        {KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            class="network-item"
            aria-current={currentViewer.value.kind === kind}
            popovertarget="network-menu"
            popovertargetaction="hide"
            onClick={() => showNetwork(kind)}
          >
            {NETWORK_TITLES[kind]}
          </button>
        ))}
      </div>
    </nav>
  )
}
