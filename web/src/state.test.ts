import { beforeEach, expect, test, vi } from 'vitest'
import { decode } from './data/decode.ts'
import { loadNetwork } from './data/load.ts'
import { currentViewer, showNetwork, Viewer } from './state.ts'
import {
  DIRECT,
  DORF,
  GABEL,
  HUBSTADT,
  KREUZ,
  networkFile,
  routesFile,
  VIA_DORF,
  WESTERN,
  withAbroad,
} from './testing/smallNetwork.ts'

vi.mock('./data/load.ts', () => ({ loadNetwork: vi.fn() }))

const load = vi.mocked(loadNetwork)

beforeEach(() => {
  load.mockReset()
  load.mockImplementation(async () => decode(networkFile, routesFile))
})

test('loads each network when it is first shown, and keeps its state while the other one is shown', async () => {
  await showNetwork('regional')
  expect(load.mock.calls).toEqual([['regional']])
  const regional = currentViewer.value
  regional.addHub(HUBSTADT)
  regional.toggleHighlight(1)
  const zoom = { factor: 2, center: { x: 1, y: 1 } }
  regional.zoom.value = zoom

  await showNetwork('long-distance')
  expect(load.mock.calls).toEqual([['regional'], ['long-distance']])
  const longDistance = currentViewer.value
  expect(longDistance.highlightedRoute.value).toBeNull()
  expect(longDistance.zoom.value).toBeNull()
  longDistance.toggleHighlight(0)

  await showNetwork('regional')
  expect(load).toHaveBeenCalledTimes(2)
  expect(currentViewer.value).toBe(regional)
  expect(regional.selectedHubs.value).toEqual([HUBSTADT])
  expect(regional.highlightedRoute.value).toBe(1)
  expect(regional.zoom.value).toEqual(zoom)
})

test('only the regional network needs a selected hub station', async () => {
  const regional = new Viewer('regional')
  const longDistance = new Viewer('long-distance')
  await Promise.all([regional.load(), longDistance.load()])
  expect(regional.selection.value).toBeNull()
  expect(longDistance.selection.value?.shown.routes).toEqual([0, 1, 2])
})

test('the long-distance network starts with Germany, and changing the area keeps the highlighted route if possible', async () => {
  // Only RE1 has a path within Germany.
  load.mockResolvedValue(withAbroad(decode(networkFile, routesFile), [GABEL, DORF, KREUZ]))
  const viewer = new Viewer('long-distance')
  await viewer.load()
  expect(viewer.selection.value?.shown.routes).toEqual([0])
  viewer.toggleHighlight(0)
  viewer.zoom.value = { factor: 2, center: { x: 1, y: 1 } }
  viewer.listScroll = 100

  viewer.showArea('entire')
  expect(viewer.selection.value?.shown.routes).toEqual([0, 1, 2, 3])
  expect(viewer.highlightedRoute.value).toBe(0)
  expect(viewer.zoom.value).toBeNull()
  expect(viewer.listScroll).toBe(0)

  viewer.toggleHighlight(2)
  viewer.showArea('germany')
  expect(viewer.highlightedRoute.value).toBeNull()
})

test('a route span can be selected in the long-distance network, and the only one of a route is selected with it', async () => {
  const viewer = new Viewer('long-distance')
  await viewer.load()
  const state = () => [viewer.highlightedRoute.value, viewer.selectedSpan.value]
  viewer.toggleRouteSpan(2)
  expect(state()).toEqual([1, 2])
  expect(viewer.highlight.value?.coloredSpans).toEqual([2])
  viewer.toggleRouteSpan(1)
  expect(state()).toEqual([1, 1])
  // From one route span to all of them, then to nothing.
  viewer.toggleHighlight(1)
  expect(state()).toEqual([1, null])
  viewer.toggleHighlight(1)
  expect(state()).toEqual([null, null])

  viewer.toggleHighlight(0)
  expect(state()).toEqual([0, 0])
  viewer.toggleHighlight(0)
  expect(state()).toEqual([null, null])
  viewer.toggleRouteSpan(0)
  viewer.toggleRouteSpan(0)
  expect(state()).toEqual([null, null])
  viewer.toggleRouteSpan(2)
  viewer.toggleHighlight(0)
  expect(state()).toEqual([0, 0])
})

test('selecting a route on a line section selects its route span there, or nothing if it is selected already', async () => {
  const network = decode(networkFile, routesFile)
  // RB2a with its route spans in the other order, and S3 without any.
  const routes = network.routes
    .with(1, { ...network.routes[1], routeSpans: [2, 1] })
    .with(3, { ...network.routes[3], routeSpans: [] })
  load.mockResolvedValue({ ...network, routes })
  const viewer = new Viewer('long-distance')
  await viewer.load()
  viewer.showArea('entire')
  const state = () => [viewer.highlightedRoute.value, viewer.selectedSpan.value]
  const gabelDorf = { line: VIA_DORF, from: 0, to: 1 }
  const dorfKreuz = { line: VIA_DORF, from: 1, to: 2 }
  viewer.toggleRouteOn(1, gabelDorf)
  expect(state()).toEqual([1, 1])
  expect(viewer.isSelectedOn(1, gabelDorf)).toBe(true)
  expect(viewer.isSelectedOn(1, dorfKreuz)).toBe(false)
  viewer.toggleRouteOn(1, dorfKreuz)
  expect(state()).toEqual([1, 2])
  viewer.toggleRouteOn(1, dorfKreuz)
  expect(state()).toEqual([null, null])

  const western = { line: WESTERN, from: 0, to: 1 }
  viewer.toggleRouteOn(3, western)
  expect(state()).toEqual([3, null])
  expect(viewer.isSelectedOn(3, western)).toBe(true)
  viewer.toggleRouteOn(3, western)
  expect(state()).toEqual([null, null])
})

test('selecting a route on a line section of the regional network highlights all of it', async () => {
  const viewer = new Viewer('regional')
  await viewer.load()
  viewer.addHub(HUBSTADT)
  const direct = { line: DIRECT, from: 0, to: 1 }
  viewer.toggleRouteOn(0, direct)
  expect([viewer.highlightedRoute.value, viewer.selectedSpan.value]).toEqual([0, null])
  expect(viewer.isSelectedOn(0, direct)).toBe(true)
  viewer.toggleRouteOn(0, direct)
  expect(viewer.highlightedRoute.value).toBeNull()
})

test('hovering highlights an entry of the list as if it were clicked, with the selected one behind it', async () => {
  const viewer = new Viewer('long-distance')
  await viewer.load()
  const state = () => [viewer.highlight.value?.coloredSpans, viewer.highlightBehind.value?.coloredSpans]
  viewer.hovered.value = { route: 1, routeSpan: 2 }
  expect(state()).toEqual([[2], undefined])
  expect(viewer.highlightedRoute.value).toBeNull()

  viewer.toggleRouteSpan(1)
  expect(state()).toEqual([[2], [1]])
  viewer.hovered.value = { route: 1, routeSpan: null }
  expect(state()).toEqual([[1, 2], [1]])
  viewer.hovered.value = { route: 1, routeSpan: 1 }
  expect(state()).toEqual([[1], undefined])

  // The only route span of the route.
  viewer.hovered.value = { route: 0, routeSpan: null }
  expect(viewer.highlight.value?.selected).toBeDefined()
  viewer.hovered.value = null
  expect(state()).toEqual([[1], undefined])
})

test('no route span is selected in the regional network', async () => {
  const viewer = new Viewer('regional')
  await viewer.load()
  viewer.addHub(HUBSTADT)
  viewer.toggleHighlight(0)
  expect(viewer.selectedSpan.value).toBeNull()
  expect(viewer.highlight.value?.selected).toBeUndefined()
})

test('tries again after loading has failed', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  load.mockRejectedValueOnce(new Error('offline'))
  const viewer = new Viewer('regional')
  await viewer.load()
  expect(viewer.loading.value).toEqual({ status: 'failed', message: 'offline' })
  await viewer.load()
  expect(viewer.loading.value.status).toBe('loaded')
})
