import type { Area, Viewer } from '../state.ts'

const AREAS: [Area, string][] = [
  ['germany', 'Germany'],
  ['entire', 'Entire network'],
]

/** Chooses how much of the long-distance network is shown. */
export function AreaChoice({ viewer }: { viewer: Viewer }) {
  return (
    <fieldset class="area-choice" aria-label="Shown area">
      {AREAS.map(([area, label]) => (
        <label key={area}>
          <input type="radio" name="area" checked={viewer.area.value === area} onChange={() => viewer.showArea(area)} />{' '}
          {label}
        </label>
      ))}
    </fieldset>
  )
}
