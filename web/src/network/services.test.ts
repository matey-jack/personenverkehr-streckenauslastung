import { expect, test } from 'vitest'
import { decode } from '../data/decode.ts'
import { DIRECT, EASTERN, networkFile, servicesFile, VIA_DORF, WESTERN } from '../testing/smallNetwork.ts'
import { servicesOn } from './services.ts'

const network = decode(networkFile, servicesFile)

test('separates the route spans from the routes that only have other trips there', () => {
  // S3 has a route span, but no path is known for it.
  expect(servicesOn(network, { line: WESTERN, from: 0, to: 1 })).toEqual({
    routeSpans: ['RB2a', 'RE1'],
    otherRoutes: ['S3'],
  })
  expect(servicesOn(network, { line: EASTERN, from: 1, to: 2 })).toEqual({ routeSpans: ['RE1'], otherRoutes: ['RB2'] })
})

test('lists a route as another one only if none of its route spans uses any of the sections', () => {
  expect(servicesOn(network, { line: EASTERN, from: 0, to: 2 })).toEqual({
    routeSpans: ['RB2a', 'RE1'],
    otherRoutes: [],
  })
  expect(servicesOn(network, { line: VIA_DORF, from: 0, to: 2 })).toEqual({
    routeSpans: ['RB2a', 'RB2b'],
    otherRoutes: [],
  })
})

test('lists each name once, also if several routes have it', () => {
  const named = (...names: string[]) => ({
    ...network,
    routes: network.routes.map((route, i) => ({ ...route, shortName: names[i] })),
    routeSpans: network.routeSpans.map((span) => ({ ...span, name: names[span.route] })),
  })
  const western = { line: WESTERN, from: 0, to: 1 }
  expect(servicesOn(named('S6', 'S6', 'S6', 'S7'), western)).toEqual({ routeSpans: ['S6'], otherRoutes: ['S7'] })
  expect(servicesOn(named('S6', 'S7', 'S8', 'S6'), western)).toEqual({ routeSpans: ['S6', 'S7'], otherRoutes: [] })
})

test('sorts the numbers in the names by value', () => {
  const names = ['RE16', 'RE3', 'RE3', 'S1']
  const routeSpans = network.routeSpans.map((span) => ({ ...span, name: names[span.route] }))
  const { routeSpans: sorted } = servicesOn({ ...network, routeSpans }, { line: DIRECT, from: 0, to: 1 })
  expect(sorted).toEqual(['RE3', 'RE16'])
})
