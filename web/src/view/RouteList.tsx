import { useSignal } from '@preact/signals'
import { useLayoutEffect, useRef } from 'preact/hooks'
import { CATEGORIES, type Category } from '../network/names.ts'
import { type ListedRoute, partInView } from '../network/routeList.ts'
import type { ListEntry, Viewer } from '../state.ts'

/** Between a route and its tooltip, in pixels. */
const TOOLTIP_OFFSET = 4

const CATEGORY_TITLES: Record<Category, string> = { intercity: 'InterCity', ice: 'ICE', others: 'Others' }

interface AgencyTooltip {
  agency: string
  /** In the window, in pixels. */
  left: number
  top: number
}

export function RouteList({ viewer, routes }: { viewer: Viewer; routes: ListedRoute[] }) {
  const tooltip = useSignal<AgencyTooltip | null>(null)
  const list = useRef<HTMLElement>(null)
  const categories = CATEGORIES.map((category) => ({
    category,
    routes: routes.filter((route) => route.category === category),
  })).filter(({ routes }) => routes.length > 0)
  /** The index of the selected tab. */
  const tab = useSignal(0)
  const updateTab = () => {
    if (!list.current || viewer.kind === 'regional') return
    const { scrollTop, scrollHeight, clientHeight } = list.current
    const starts = [...list.current.querySelectorAll('ul')].map((part) => startOf(part, list.current))
    if (starts.length > 0) tab.value = partInView({ starts, scrollTop, maxScrollTop: scrollHeight - clientHeight })
  }
  const jumpTo = (index: number) => {
    const part = list.current?.querySelectorAll('ul')[index]
    // The tab follows from the scroll event.
    if (list.current && part) list.current.scrollTop = startOf(part, list.current)
  }
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = viewer.listScroll
    updateTab()
  }, [viewer, viewer.area.value])
  // It can also be selected in the graph.
  const route = viewer.highlightedRoute.value
  const routeSpan = viewer.selectedSpan.value
  const scrolledTo = useRef({ route, routeSpan })
  useLayoutEffect(() => {
    if (scrolledTo.current.route === route && scrolledTo.current.routeSpan === routeSpan) return
    scrolledTo.current = { route, routeSpan }
    const entry = list.current?.querySelector('[aria-pressed="true"]')
    if (!list.current || !entry) return
    const visible = list.current.getBoundingClientRect()
    const { top, bottom } = entry.getBoundingClientRect()
    // In the middle, so that other routes with the same name are visible too.
    if (top < visible.top || bottom > visible.bottom) entry.scrollIntoView({ block: 'center' })
  }, [route, routeSpan])
  const hide = () => {
    tooltip.value = null
  }
  const show = (agency: string | null, { currentTarget }: { currentTarget: HTMLElement }) => {
    const { top } = currentTarget.getBoundingClientRect()
    // Beside the whole entry: beside the name of a route, it would cover its route spans.
    const { right } = (currentTarget.closest('li') ?? currentTarget).getBoundingClientRect()
    tooltip.value = agency === null ? null : { agency, left: right + TOOLTIP_OFFSET, top }
  }
  const leave = () => {
    hide()
    viewer.hovered.value = null
  }
  const handlersOf = (entry: ListEntry, agency: string | null, toggle: () => void) => ({
    onMouseEnter: (event: { currentTarget: HTMLElement }) => {
      show(agency, event)
      viewer.hovered.value = entry
    },
    onMouseLeave: leave,
    onFocus: (event: { currentTarget: HTMLElement }) => {
      show(agency, event)
      // Not after a click, or when the window gets the focus back.
      if (event.currentTarget.matches(':focus-visible')) viewer.hovered.value = entry
    },
    onBlur: leave,
    onClick: () => {
      toggle()
      // Else, nothing would change in the graph when the route is no longer selected.
      viewer.hovered.value = null
    },
  })
  const routeList = (
    <nav
      ref={list}
      class="route-list"
      aria-label="Shown routes"
      onScroll={(event) => {
        viewer.listScroll = event.currentTarget.scrollTop
        hide()
        updateTab()
      }}
    >
      {categories.map(({ category, routes }) => (
        <ul
          key={category}
          {...(viewer.kind === 'long-distance' && { class: 'category', 'aria-label': CATEGORY_TITLES[category] })}
        >
          {routes.map(({ route, name, agency, routeSpans }) => {
            const spans = routeSpans.map(({ routeSpan, ends }) => {
              const text = (
                <small key={routeSpan} class={colorClass(viewer, routeSpan)}>
                  {ends}
                </small>
              )
              if (viewer.kind === 'regional') return text
              return (
                <button
                  key={routeSpan}
                  type="button"
                  class="route-button"
                  aria-pressed={viewer.selectedSpan.value === routeSpan}
                  {...handlersOf({ route, routeSpan }, agency, () => viewer.toggleRouteSpan(routeSpan))}
                >
                  {text}
                </button>
              )
            })
            return (
              <li key={route}>
                <button
                  type="button"
                  class="route-button"
                  aria-pressed={viewer.highlightedRoute.value === route && viewer.selectedSpan.value === null}
                  {...handlersOf({ route, routeSpan: null }, agency, () => viewer.toggleHighlight(route))}
                >
                  {name}
                  {viewer.kind === 'regional' && spans}
                </button>
                {viewer.kind === 'long-distance' && <div>{spans}</div>}
              </li>
            )
          })}
        </ul>
      ))}
      {tooltip.value && (
        <div
          class="tooltip agency"
          role="tooltip"
          style={{ left: `${tooltip.value.left}px`, top: `${tooltip.value.top}px` }}
        >
          {tooltip.value.agency}
        </div>
      )}
    </nav>
  )
  if (viewer.kind === 'regional') return routeList
  return (
    <>
      <nav class="category-tabs" aria-label="Categories">
        {categories.map(({ category }, i) => (
          <button
            key={category}
            type="button"
            class="category-tab"
            aria-current={tab.value === i}
            onClick={() => jumpTo(i)}
          >
            {CATEGORY_TITLES[category]}
          </button>
        ))}
      </nav>
      {routeList}
    </>
  )
}

/** Where a part of the list starts, from the top of the list's content, in pixels. */
function startOf(part: Element, list: Element | null) {
  if (!list) return 0
  return part.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop
}

/** For the color in which the graph shows a route span of the highlighted routes. */
function colorClass({ highlight, highlightBehind }: Viewer, routeSpan: number) {
  const color = highlight.value?.coloredSpans.indexOf(routeSpan) ?? -1
  if (color >= 0) return `color-${color}`
  return highlightBehind.value?.coloredSpans.includes(routeSpan) ? 'color-behind' : undefined
}
