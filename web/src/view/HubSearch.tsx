import { useSignal } from '@preact/signals'
import type { Network } from '../data/model.ts'
import { searchHubs } from '../network/searchHubs.ts'
import type { Viewer } from '../state.ts'

const MAX_OPTIONS = 10

/** Search box for the first hub station. The focus stays in the input; the arrow keys move the active option. */
export function HubSearch({ viewer, network }: { viewer: Viewer; network: Network }) {
  const query = useSignal('')
  const open = useSignal(false)
  const active = useSignal(0)
  const options = open.value ? searchHubs(network, query.value, MAX_OPTIONS) : []

  function show() {
    open.value = true
    active.value = 0
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      open.value = false
    } else if (event.key === 'Enter') {
      if (options.length > 0) viewer.addHub(options[active.value].node)
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault() // It would move the cursor in the input.
      const step = event.key === 'ArrowDown' ? 1 : -1
      if (!open.value) show()
      else if (options.length > 0) active.value = (active.value + step + options.length) % options.length
    }
  }

  return (
    <div class="hub-search">
      <label for="hub-search">Starting hub station</label>
      <div class="combobox">
        <input
          id="hub-search"
          type="text"
          role="combobox"
          autocomplete="off"
          aria-autocomplete="list"
          aria-expanded={options.length > 0}
          aria-controls="hub-options"
          aria-activedescendant={options.length > 0 ? `hub-option-${active.value}` : undefined}
          value={query.value}
          onInput={(event) => {
            query.value = event.currentTarget.value
            show()
          }}
          onClick={show}
          onBlur={() => {
            open.value = false
          }}
          onKeyDown={onKeyDown}
        />
        <div id="hub-options" role="listbox" aria-label="Hub stations" hidden={options.length === 0}>
          {options.map(({ node }, i) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: the input handles the keys.
            <div
              key={node}
              id={`hub-option-${i}`}
              role="option"
              tabIndex={-1}
              aria-selected={i === active.value}
              // Keeps the focus in the input, whose blur event would remove the option before the click.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => viewer.addHub(node)}
            >
              {network.nodes[node].name}
            </div>
          ))}
        </div>
        {open.value && options.length === 0 && (
          <p class="no-match" role="status">
            No hub station found
          </p>
        )}
      </div>
    </div>
  )
}
