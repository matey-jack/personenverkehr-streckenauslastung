import { beforeEach, expect, test, vi } from 'vitest'
import { decode } from './data/decode.ts'
import { loadNetwork } from './data/load.ts'
import { currentViewer, showNetwork, Viewer } from './state.ts'
import { DORF, GABEL, HUBSTADT, KREUZ, networkFile, routesFile, withAbroad } from './testing/smallNetwork.ts'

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
  expect(regional.shown.value).toBeNull()
  expect(longDistance.shown.value?.routes).toEqual([0, 1, 2, 3])
})

test('the long-distance network starts with Germany, and changing the area keeps the highlighted route if possible', async () => {
  // RB2b, the route 2, is entirely abroad.
  load.mockResolvedValue(withAbroad(decode(networkFile, routesFile), [GABEL, DORF, KREUZ]))
  const viewer = new Viewer('long-distance')
  await viewer.load()
  expect(viewer.shown.value?.routes).toEqual([0, 1])
  viewer.toggleHighlight(1)
  viewer.zoom.value = { factor: 2, center: { x: 1, y: 1 } }
  viewer.listScroll = 100

  viewer.showArea('entire')
  expect(viewer.shown.value?.routes).toEqual([0, 1, 2, 3])
  expect(viewer.highlightedRoute.value).toBe(1)
  expect(viewer.zoom.value).toBeNull()
  expect(viewer.listScroll).toBe(0)

  viewer.toggleHighlight(2)
  viewer.showArea('germany')
  expect(viewer.highlightedRoute.value).toBeNull()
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
