import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Viewer } from './state.ts'
import { smallMap } from './testing/smallMap.ts'

let viewer: Viewer
const fetchMock = vi.fn()

beforeEach(async () => {
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockImplementation(async (url: string) => Response.json(url.endsWith('map.json') ? smallMap : {}))
  viewer = new Viewer()
  await viewer.load()
  viewer.size.value = { width: 800, height: 600 }
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  fetchMock.mockReset()
})

test('selecting a line section highlights its line and loads the details once', async () => {
  await viewer.select(2)
  expect(viewer.highlightedLine.value).toBe('2000')
  expect(viewer.details.value?.status).toBe('loaded')
  await viewer.select(0)
  expect(viewer.highlightedLine.value).toBe('1000')
  expect(fetchMock).toHaveBeenCalledTimes(2)
  viewer.clear()
  expect(viewer.highlightedLine.value).toBeNull()
})

test('tries again to load the details after a failure', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }))
  await viewer.select(0)
  expect(viewer.details.value).toMatchObject({ status: 'failed', message: expect.stringContaining('500') })
  await viewer.select(0)
  expect(viewer.details.value?.status).toBe('loaded')
})

test('a search result replaces the selection and moves the map', async () => {
  await viewer.select(0)
  viewer.show({ line: '2000' })
  expect(viewer.selectedSection.value).toBeNull()
  expect(viewer.highlightedLine.value).toBe('2000')
  const line = viewer.zoom.value
  viewer.show({ point: 1 })
  expect(viewer.highlightedLine.value).toBeNull()
  expect(viewer.zoom.value?.center.x).toBeCloseTo(0)
  expect(viewer.zoom.value?.factor).toBeGreaterThan(line?.factor ?? 0)
})
