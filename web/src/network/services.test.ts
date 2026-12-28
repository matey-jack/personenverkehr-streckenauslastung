import { expect, test } from 'vitest'
import { decode } from '../data/decode.ts'
import { DIRECT, EASTERN, networkFile, servicesFile, VIA_DORF, WESTERN } from '../testing/smallNetwork.ts'
import { servicesOn } from './services.ts'

const network = decode(networkFile, servicesFile)

/** The network with other names for its routes. */
const named = (...names: string[]) => ({
  ...network,
  routes: network.routes.map((route, i) => ({ ...route, name: names[i] })),
})

test('separates the routes with a route span there from those that only have other trips there', () => {
  // S3 has a route span, but no path is known for it.
  expect(servicesOn(network, { line: WESTERN, from: 0, to: 1 })).toEqual({
    routesOfSpans: ['RB2a', 'RE1'],
    otherRoutes: ['S3'],
  })
  expect(servicesOn(network, { line: EASTERN, from: 1, to: 2 })).toEqual({
    routesOfSpans: ['RE1'],
    otherRoutes: ['RB2a'],
  })
})

test('lists a route as another one only if none of its route spans uses any of the sections', () => {
  expect(servicesOn(network, { line: EASTERN, from: 0, to: 2 })).toEqual({
    routesOfSpans: ['RB2a', 'RE1'],
    otherRoutes: [],
  })
  // Two route spans of the same route.
  expect(servicesOn(network, { line: VIA_DORF, from: 0, to: 2 })).toEqual({
    routesOfSpans: ['RB2a'],
    otherRoutes: [],
  })
})

test('lists each name once, also if several routes have it', () => {
  const western = { line: WESTERN, from: 0, to: 1 }
  expect(servicesOn(named('S6', 'S6', 'S6', 'S7'), western)).toEqual({ routesOfSpans: ['S6'], otherRoutes: ['S7'] })
  expect(servicesOn(named('S6', 'S7', 'S8', 'S6'), western)).toEqual({ routesOfSpans: ['S6', 'S7'], otherRoutes: [] })
})

test('sorts the numbers in the names by value', () => {
  const { routesOfSpans } = servicesOn(named('RE16', 'RE3', 'RE3', 'S1'), { line: DIRECT, from: 0, to: 1 })
  expect(routesOfSpans).toEqual(['RE3', 'RE16'])
})
