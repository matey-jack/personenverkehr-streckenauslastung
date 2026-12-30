import type { NetworkKind } from '../data/model.ts'
import { currentViewer, showNetwork } from '../state.ts'

const NETWORK_TITLES: Record<NetworkKind, string> = {
  regional: 'Regional network',
  'long-distance': 'Long-distance network',
}

const KINDS: NetworkKind[] = ['regional', 'long-distance']

/**
 * The heading, which is also the menu that switches between the networks. The menu covers the heading and repeats its
 * title at the same place, so it looks like a frame around it. As a popover, the browser opens and closes it.
 */
export function NetworkMenu() {
  const current = currentViewer.value.kind
  return (
    <>
      <h1>
        <button type="button" class="network-title" popovertarget="network-menu">
          {NETWORK_TITLES[current]}
          <Arrow />
        </button>
      </h1>
      <nav id="network-menu" class="network-menu" aria-label="Networks" popover="auto">
        {[current, ...KINDS.filter((kind) => kind !== current)].map((kind) => (
          <button
            key={kind}
            type="button"
            class="network-title"
            aria-current={kind === current}
            // The heading is covered, so the focus has to be here.
            autofocus={kind === current}
            popovertarget="network-menu"
            popovertargetaction="hide"
            onClick={() => showNetwork(kind)}
          >
            {NETWORK_TITLES[kind]}
            {kind === current && <Arrow />}
          </button>
        ))}
      </nav>
    </>
  )
}

function Arrow() {
  return (
    <span class="arrow" aria-hidden="true">
      ▾
    </span>
  )
}
