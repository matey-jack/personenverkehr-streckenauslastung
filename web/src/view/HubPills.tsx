import type { Network } from '../data/model.ts'
import type { Viewer } from '../state.ts'

export function HubPills({ viewer, network }: { viewer: Viewer; network: Network }) {
  return (
    <div class="hub-pills">
      <ul aria-label="Selected hub stations">
        {viewer.selectedHubs.value.map((hub) => {
          const { name } = network.nodes[hub]
          return (
            <li key={hub}>
              {name}
              <button type="button" aria-label={`Remove ${name}`} onClick={() => viewer.removeHub(hub)}>
                ×
              </button>
            </li>
          )
        })}
      </ul>
      <button type="button" onClick={() => viewer.clearHubs()}>
        Clear all
      </button>
    </div>
  )
}
