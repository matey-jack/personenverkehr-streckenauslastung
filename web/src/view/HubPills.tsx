import type { RegionalNetwork } from '../data/model.ts'
import { clearHubs, removeHub, selectedHubs } from '../state.ts'

export function HubPills({ network }: { network: RegionalNetwork }) {
  return (
    <div class="hub-pills">
      <ul aria-label="Selected hub stations">
        {selectedHubs.value.map((hub) => {
          const { name } = network.nodes[hub]
          return (
            <li key={hub}>
              {name}
              <button type="button" aria-label={`Remove ${name}`} onClick={() => removeHub(hub)}>
                ×
              </button>
            </li>
          )
        })}
      </ul>
      <button type="button" onClick={clearHubs}>
        Clear all
      </button>
    </div>
  )
}
