import { expect, test } from 'vitest'
import { networkFile, routesFile } from '../testing/smallNetwork.ts'
import { checkNetworkFile, checkRoutesFile } from './files.ts'

test('accepts the current format and version', () => {
  expect(checkNetworkFile(networkFile)).toBe(networkFile)
  expect(checkRoutesFile(routesFile)).toBe(routesFile)
})

test('rejects another version', () => {
  expect(() => checkNetworkFile({ ...networkFile, version: 2 })).toThrow('network.json has version 2')
  expect(() => checkRoutesFile({ ...routesFile, version: 2 })).toThrow('routes.json has version 2')
})

test('rejects routes for another version of the network', () => {
  expect(() => checkRoutesFile({ ...routesFile, network: { version: 2 } })).toThrow('refers to version 2')
})

test.each([[null], [[]], ['text'], [routesFile]])('rejects anything that is not a network file (%#)', (json) => {
  expect(() => checkNetworkFile(json)).toThrow('not a file of the format')
})
