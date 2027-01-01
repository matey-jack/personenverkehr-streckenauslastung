import { useSignal } from '@preact/signals'
import { useMemo } from 'preact/hooks'
import type { Infrastructure } from '../data/model.ts'
import { createSearch, type Found } from '../infrastructure/search.ts'
import type { Viewer } from '../state.ts'

const MAX_OPTIONS = 12

/** The focus stays in the input; the arrow keys move the active option. */
export function SearchBox({ viewer, infrastructure }: { viewer: Viewer; infrastructure: Infrastructure }) {
  const query = useSignal('')
  const open = useSignal(false)
  const active = useSignal(0)
  const search = useMemo(() => createSearch(infrastructure), [infrastructure])
  const options = open.value ? search(query.value, MAX_OPTIONS) : []

  const nameOf = (found: Found) => ('line' in found ? `Line ${found.line}` : infrastructure.points[found.point].opName)

  function show() {
    open.value = true
    active.value = 0
  }

  function choose(found: Found) {
    query.value = 'line' in found ? found.line : nameOf(found)
    open.value = false
    viewer.show(found)
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      open.value = false
    } else if (event.key === 'Enter') {
      if (options.length > 0) choose(options[active.value])
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault() // It would move the cursor in the input.
      const step = event.key === 'ArrowDown' ? 1 : -1
      if (!open.value) show()
      else if (options.length > 0) active.value = (active.value + step + options.length) % options.length
    }
  }

  return (
    <div class="search">
      <label for="search">Operational point or line number</label>
      <div class="combobox">
        <input
          id="search"
          type="text"
          role="combobox"
          autocomplete="off"
          aria-autocomplete="list"
          aria-expanded={options.length > 0}
          aria-controls="search-options"
          aria-activedescendant={options.length > 0 ? `search-option-${active.value}` : undefined}
          value={query.value}
          onInput={(event) => {
            query.value = event.currentTarget.value
            show()
          }}
          onClick={(event) => {
            event.currentTarget.select()
            show()
          }}
          onBlur={() => {
            open.value = false
          }}
          onKeyDown={onKeyDown}
        />
        <div id="search-options" role="listbox" aria-label="Search results" hidden={options.length === 0}>
          {options.map((found, i) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: the input handles the keys.
            <div
              key={'line' in found ? `line-${found.line}` : found.point}
              id={`search-option-${i}`}
              role="option"
              tabIndex={-1}
              aria-selected={i === active.value}
              // Keeps the focus in the input, whose blur event would remove the option before the click.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(found)}
            >
              {nameOf(found)}
              {'point' in found && <small> {infrastructure.points[found.point].opType}</small>}
            </div>
          ))}
        </div>
        {options.length === 0 && open.value && query.value.trim() !== '' && (
          <p class="no-match" role="status">
            Nothing found
          </p>
        )}
      </div>
    </div>
  )
}
