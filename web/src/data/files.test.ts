import { expect, test } from 'vitest'
import { networkFile, servicesFile } from '../testing/smallNetwork.ts'
import { checkNetworkFile, checkServicesFile } from './files.ts'

test('accepts the current format and version', () => {
  expect(checkNetworkFile(networkFile)).toBe(networkFile)
  expect(checkServicesFile(servicesFile)).toBe(servicesFile)
})

test('rejects another version', () => {
  expect(() => checkNetworkFile({ ...networkFile, version: 2 })).toThrow('network.json has version 2')
  expect(() => checkServicesFile({ ...servicesFile, version: 2 })).toThrow('services.json has version 2')
})

test('rejects services for another version of the network', () => {
  expect(() => checkServicesFile({ ...servicesFile, network: { version: 2 } })).toThrow('refers to version 2')
})

test.each([[null], [[]], ['text'], [servicesFile]])('rejects anything that is not a network file (%#)', (json) => {
  expect(() => checkNetworkFile(json)).toThrow('not a file of the format')
})
