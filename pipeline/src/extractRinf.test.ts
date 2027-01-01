import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { openDuckDb, sqlPath } from './duckDb.ts'
import { extractRinf } from './extractRinf.ts'

const ERA = 'http://data.europa.eu/949/'
const COUNTRY = 'http://publications.europa.eu/resource/authority/country/'

/** Statements in the graph [graph] about [subject]. Values that start with a quote are literals, others are names. */
function about(graph: string, subject: string, properties: Record<string, string | string[]>): string[] {
  const iri = (name: string) => `<${name.startsWith('http') ? name : ERA + name}>`
  return Object.entries(properties).flatMap(([property, values]) =>
    [values]
      .flat()
      .map(
        (value) =>
          `${iri(subject)} ${iri(property)} ${value.startsWith('"') ? value : iri(value)} ${iri(`graph/${graph}`)} .`,
      ),
  )
}

const element = (type: string, id: string, validity: string, country = 'DEU') => ({
  type,
  canonicalURI: id,
  validity,
  inCountry: COUNTRY + country,
})

const point = (id: string, kilometer: string, offset: string) => [
  ...about('0080', id, { lat: '"48.7"^^<double>', long: '"9.4"', hasLrsCoordinate: `${id}-lrs` }),
  ...about('0080', `${id}-lrs`, { offsetFromKilometricPost: `"${offset}"`, kmPost: `${id}-post` }),
  ...about('0080', `${id}-post`, { kilometer: `"${kilometer}"`, hasLRS: 'line/a' }),
]

const operationalPoint = (id: string, uopid: string, validity: string, name: string) =>
  about('0080', id, {
    ...element('OperationalPoint', `operationalPoint/${uopid}`, validity),
    opName: `"${name}"@en`,
    opType: 'concepts/op-types/10',
    netReference: `${id}-ref`,
  })

const LINES = [
  ...about('0080', 'v2026', { hasBeginning: 'd1', hasEnd: 'd2' }),
  ...about('0080', 'v2027', { hasBeginning: 'd3' }),
  ...about('0080', 'd1', { inXSDDate: '"2026-01-01"' }),
  ...about('0080', 'd2', { inXSDDate: '"2026-12-31"' }),
  ...about('0080', 'd3', { inXSDDate: '"2027-01-01"' }),
  ...about('rinf/skos', 'concepts/op-types/10', { prefLabel: ['"station"@en', '"estación"@es'] }),
  ...about('0080', 'line/a', { lineId: '"4700"' }),

  ...operationalPoint('old', 'DE1', 'v2026', 'Old name'),
  ...operationalPoint('one', 'DE1', 'v2027', 'Göppingen'),
  ...operationalPoint('two', 'EU2', 'v2027', 'Grenze'),
  ...point('one-ref', '41.0', '956.0'),
  ...point('two-ref', '45.0', '-6.0'),
  ...about('0081', 'foreign', element('OperationalPoint', 'operationalPoint/EU2', 'v2027', 'AUT')),

  ...about('0080', 'sectionOfLine/x', {
    ...element('SectionOfLine', 'sectionOfLine/4700_DE1_EU2', 'v2027'),
    nationalLine: 'line/a',
    // References can lead to the version for another period.
    opStart: 'old',
    opEnd: 'two',
    lengthOfSectionOfLine: '"3.0"',
    netReference: 'shape',
  }),
  ...about('0080', 'shape', { startsAt: 'one-ref', endsAt: 'two-ref' }),
  ...about('0080', 'track-s', {
    ...element('RunningTrack', 'track/B%25C3%25BC_1', 'v2027'),
    isPartOf: 'sectionOfLine/x',
    maximumPermittedSpeed: '"160"^^<integer>',
    lineCategory: ['"P2"', '"F1"'],
    contactLineSystem: 'contact',
    gradientProfile: ['"-1.5(+42.5)"', '"+4.3(-0.361)"'],
    notApplicable: 'maximumBrakingDistance',
  }),
  ...about('0080', 'contact', { contactLineSystemType: '"Third Rail"' }),
  ...about('0080', 'track-o', { ...element('RunningTrack', 'track/2', 'v2027'), isPartOf: 'operationalPoint/x' }),
]

let dir: string
let db: Awaited<ReturnType<typeof openDuckDb>>

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'rinf-test-'))
  const file = join(dir, 'rinf.nq')
  await writeFile(file, `${LINES.join('\n')}\n`)
  db = await openDuckDb()
  await extractRinf(db, file, dir, '2027-01-01')
})

afterAll(async () => {
  db.closeSync()
  await rm(dir, { recursive: true })
})

const read = async (table: string, columns: string) =>
  (await db.runAndReadAll(`SELECT ${columns} FROM ${sqlPath(join(dir, `${table}.parquet`))}`)).getRowsJson()

test('takes only the German operational points that are valid on the date', async () => {
  expect(await read('operationalPoints', 'id, opName, opType, lat')).toEqual([
    ['DE1', 'Göppingen', 'station', 48.7],
    ['EU2', 'Grenze', 'station', 48.7],
  ])
})

test('adds the offset to the kilometric post, also a negative one', async () => {
  expect(await read('operationalPointPositions', '*')).toEqual([
    ['DE1', '4700', 41.956],
    ['EU2', '4700', 44.994],
  ])
})

test('connects sections of line to operational points', async () => {
  expect(await read('sectionsOfLine', 'lineId, opStart, opEnd, lengthOfSectionOfLine, startKm, endKm')).toEqual([
    ['4700', 'DE1', 'EU2', 3, 41.956, 44.994],
  ])
})

test('separates section tracks from station tracks and reads their properties', async () => {
  expect(await read('stationTracks', 'id')).toEqual([['2']])
  const columns =
    'id, sectionOfLine, maximumPermittedSpeed, lineCategory, contactLineSystemType, maximumBrakingDistance'
  expect(await read('sectionTracks', columns)).toEqual([
    ['Bü_1', '4700_DE1_EU2', 160, ['F1', 'P2'], 'Third Rail', null],
  ])
  expect(await read('sectionTracks', 'gradientProfile[1].km, gradientProfile[1].gradient')).toEqual([[-0.361, 4.3]])
})
