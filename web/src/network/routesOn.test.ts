import { expect, test } from 'vitest'
import { decode } from '../data/decode.ts'
import { DIRECT, EASTERN, networkFile, routesFile, VIA_DORF, WESTERN } from '../testing/smallNetwork.ts'
import { routeSpanOn, routesOn } from './routesOn.ts'

const network = decode(networkFile, routesFile)

/** The network with other names for its routes. */
const named = (...names: string[]) => ({
  ...network,
  routes: network.routes.map((route, i) => ({ ...route, name: names[i] })),
})

/** The names in both lists. */
const namesOn = (...args: Parameters<typeof routesOn>) => {
  const { routesOfSpans, otherRoutes } = routesOn(...args)
  return { routesOfSpans: routesOfSpans.map(({ name }) => name), otherRoutes: otherRoutes.map(({ name }) => name) }
}

test('separates the routes with a route span there from those that only have other trips there', () => {
  // S3 has a route span, but no path is known for it.
  expect(namesOn(network, { line: WESTERN, from: 0, to: 1 })).toEqual({
    routesOfSpans: ['RB2a', 'RE1'],
    otherRoutes: ['S3'],
  })
  expect(namesOn(network, { line: EASTERN, from: 1, to: 2 })).toEqual({
    routesOfSpans: ['RE1'],
    otherRoutes: ['RB2a'],
  })
})

test('lists a route as another one only if none of its route spans uses any of the sections', () => {
  expect(namesOn(network, { line: EASTERN, from: 0, to: 2 })).toEqual({
    routesOfSpans: ['RB2a', 'RE1'],
    otherRoutes: [],
  })
  // Two route spans of the same route.
  expect(namesOn(network, { line: VIA_DORF, from: 0, to: 2 })).toEqual({
    routesOfSpans: ['RB2a'],
    otherRoutes: [],
  })
})

test('lists each name once with all routes that have it, those with a route span there first', () => {
  const western = { line: WESTERN, from: 0, to: 1 }
  expect(routesOn(named('S6', 'S6', 'S6', 'S7'), western)).toEqual({
    routesOfSpans: [{ name: 'S6', routes: [0, 1] }],
    otherRoutes: [{ name: 'S7', routes: [3] }],
  })
  expect(routesOn(named('S6', 'S7', 'S8', 'S6'), western)).toEqual({
    routesOfSpans: [
      { name: 'S6', routes: [0, 3] },
      { name: 'S7', routes: [1] },
    ],
    otherRoutes: [],
  })
})

test('sorts the numbers in the names by value', () => {
  const { routesOfSpans } = namesOn(named('RE16', 'RE3', 'RE3', 'S1'), { line: DIRECT, from: 0, to: 1 })
  expect(routesOfSpans).toEqual(['RE3', 'RE16'])
})

test('finds the first route span of a route on the sections, else its first one', () => {
  // RB2a has the route spans 1 and 2. Only the first one runs between Gabel and Dorf.
  expect(routeSpanOn(network, 1, { line: VIA_DORF, from: 1, to: 2 })).toBe(1)
  const reordered = { ...network, routes: network.routes.with(1, { ...network.routes[1], routeSpans: [2, 1] }) }
  expect(routeSpanOn(reordered, 1, { line: VIA_DORF, from: 1, to: 2 })).toBe(2)
  expect(routeSpanOn(reordered, 1, { line: VIA_DORF, from: 0, to: 1 })).toBe(1)
  expect(routeSpanOn(reordered, 1, { line: EASTERN, from: 1, to: 2 })).toBe(2)
  const withoutSpans = { ...network, routes: network.routes.with(1, { ...network.routes[1], routeSpans: [] }) }
  expect(routeSpanOn(withoutSpans, 1, { line: EASTERN, from: 1, to: 2 })).toBeNull()
})
