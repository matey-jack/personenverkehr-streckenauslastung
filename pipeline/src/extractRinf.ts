import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DuckDBConnection } from '@duckdb/node-api'
import { sqlPath } from './duckDb.ts'

/** A column of an output table. */
type Column = {
  name: string
  /** The RINF property. With a dot: the property of the object that the first property refers to. */
  property: string
  /** An SQL type. With `[]`: the property can have several values. */
  type: string
}

/** Columns of one [type]. A column has the name of the property, or of its part after the dot. */
function columns(type: string, ...properties: string[]): Column[] {
  return properties.map((property) => ({ name: property.split('.').at(-1) as string, property, type }))
}

const renamed = (name: string, property: string): Column => ({ name, property, type: 'VARCHAR' })

const SECTION_TRACK_COLUMNS: Column[] = [
  renamed('sectionOfLine', 'isPartOf'),
  ...columns('VARCHAR', 'trackId', 'trackDirection'),
  ...columns('INTEGER', 'maximumPermittedSpeed'),
  // The contact line
  ...columns('VARCHAR', 'contactLineSystem.contactLineSystemType', 'contactLineSystem.energySupplySystem'),
  ...columns('VARCHAR', 'contactLineSystem.conditionalRegenerativeBrake'),
  ...columns('INTEGER', 'contactLineSystem.maxTrainCurrent', 'contactLineSystem.maxCurrentStandstillPantograph'),
  ...columns('DOUBLE', 'contactLineSystem.minimumContactWireHeight', 'contactLineSystem.maximumContactWireHeight'),
  ...columns('BOOLEAN', 'contactLineSystem.currentLimitationRequired', 'hasPhaseSeparation', 'hasSystemSeparation'),
  ...columns('VARCHAR', 'otherPantographHead', 'tsiPantographHead', 'contactStripMaterial', 'permittedContactForce'),
  ...columns('BOOLEAN', 'automaticDroppingDeviceRequired'),
  // What the track can carry
  ...columns('VARCHAR', 'wheelSetGauge', 'railInclination', 'temperatureRange'),
  ...columns('VARCHAR[]', 'lineCategory', 'tenClassification', 'freightCorridor', 'gaugingProfile'),
  ...columns('VARCHAR[]', 'partOfTENT.tentNetworkLevel', 'partOfTENT.typeOfTraffic'),
  ...columns('VARCHAR[]', 'profileNumberSemiTrailers', 'profileNumberSwapBodies'),
  ...columns('VARCHAR', 'trackLoadCapability.loadCapabilityLineCategory'),
  ...columns('INTEGER', 'trackLoadCapability.loadCapabilitySpeed', 'minimumHorizontalRadius', 'cantDeficiency'),
  ...columns('INTEGER', 'minimumWheelDiameter', 'maximumBrakingDistance'),
  ...columns('DOUBLE', 'maximumAltitude', 'maximumTrainDeceleration'),
  ...columns('VARCHAR', 'magneticBraking', 'eddyCurrentBraking'),
  ...columns('BOOLEAN', 'hasBallast', 'hasLevelCrossings', 'hasSevereWeatherConditions', 'hasHotAxleBoxDetector'),
  ...columns('BOOLEAN', 'isQuietRoute', 'tsiSwitchCrossing', 'switchProtectControlWarning', 'switchRadioSystem'),
  // Train protection, detection and radio
  ...columns('VARCHAR[]', 'protectionLegacySystem'),
  ...columns('VARCHAR', 'etcs.etcsLevelType', 'etcs.etcsBaseline', 'etcs.etcsMVersion', 'etcs.etcsInfill'),
  ...columns('VARCHAR', 'etcs.etcsSystemCompatibility', 'etcsDegradedSituation'),
  ...columns('VARCHAR', 'safeConsistLengthInformationNecessary'),
  ...columns('BOOLEAN', 'etcs.hasETCSRestrictionsConditions', 'etcs.hasEtcsNationalPacket44', 'gprsForETCS'),
  ...columns('VARCHAR[]', 'trainDetectionSystem.trainDetectionSystemType'),
  ...columns('VARCHAR[]', 'trainDetectionSystem.trainDetectionSystemSpecificCheck'),
  ...columns('BOOLEAN', 'hasTSITrainDetection', 'gsmRNoCoverage', 'usesGroup555', 'publicNetworkRoaming'),
  ...columns('VARCHAR', 'legacyRadioSystem', 'gsmRVersion', 'gsmRActiveMobiles', 'dataRadioCompatible'),
  ...columns('VARCHAR', 'publicNetworkRoamingDetails'),
  ...columns('VARCHAR[]', 'gsmROptionalFunctions', 'gsmrNetworkCoverage'),
  // Paperwork
  ...columns('BOOLEAN', 'localRulesOrRestrictions'),
  ...columns('VARCHAR', 'localRulesOrRestrictionsDoc.documentUrl', 'specificInformation'),
  ...columns('VARCHAR[]', 'verificationINF', 'verificationENE', 'verificationCCS'),
]

const STATION_TRACK_COLUMNS: Column[] = [
  renamed('operationalPoint', 'isPartOf'),
  ...columns('VARCHAR', 'trackId', 'wheelSetGauge'),
  ...columns('VARCHAR[]', 'lineCategory'),
]

const OPERATIONAL_POINT_COLUMNS: Column[] = [
  ...columns('VARCHAR', 'opName', 'opType', 'primaryLocation.primaryLocationCode'),
]

const SECTION_OF_LINE_COLUMNS: Column[] = [
  ...columns('VARCHAR', 'nationalLine.lineId', 'opStart', 'opEnd', 'solNature'),
  ...columns('DOUBLE', 'lengthOfSectionOfLine'),
]

const PLATFORM_EDGE_COLUMNS: Column[] = [
  renamed('stationTrack', 'isPartOf'),
  ...columns('VARCHAR', 'platformId', 'platformHeight'),
  ...columns('DOUBLE', 'lengthOfPlatform'),
  ...columns('VARCHAR[]', 'tenClassification'),
]

const TUNNEL_COLUMNS: Column[] = [
  renamed('sectionTrack', 'isPartOf'),
  ...columns('VARCHAR', 'tunnelIdentification', 'rollingStockFireCategory'),
  ...columns('DOUBLE', 'lengthOfTunnel', 'crossSectionArea'),
  ...columns('BOOLEAN', 'hasEmergencyPlan'),
]

const ALL_COLUMNS = [
  ...SECTION_TRACK_COLUMNS,
  ...STATION_TRACK_COLUMNS,
  ...OPERATIONAL_POINT_COLUMNS,
  ...SECTION_OF_LINE_COLUMNS,
  ...PLATFORM_EDGE_COLUMNS,
  ...TUNNEL_COLUMNS,
]

const COUNTRY = 'http://publications.europa.eu/resource/authority/country/DEU'

/** Longer lines are skipped. They are drawings of stations, encoded as text. */
const MAX_LINE_BYTES = 2_000_000

/**
 * Extracts the infrastructure that is marked as German and valid on [date] (`YYYY-MM-DD`) from [rinfFile], ERA's RINF
 * export in the N-Quads format. Writes these Parquet files to [outDir]:
 *
 * - `operationalPoints`, with `lat` and `long`
 * - `operationalPointPositions`: the kilometre position `km` of an operational point on each of its lines
 * - `sectionsOfLine`, with `startKm` and `endKm`, the exact positions of its ends on the line
 * - `sectionTracks`: the tracks of the sections of line. `gradientProfile` has a gradient in mm/m for each `km` from
 *   which it applies. If one gradient applies to the entire track, its `km` is null.
 * - `stationTracks`: the tracks inside operational points
 * - `platformEdges`: the platform edges of the station tracks
 * - `tunnels`: the tunnels of the section tracks, with `startKm` and `endKm`
 *
 * The terms are explained in `rinf-glossary.html`. A column has the name of the RINF property it comes from. Lengths
 * of sections are in km, other lengths in m, platform heights in mm, speeds in km/h. Coded values are replaced by their
 * English label. A value is null if RINF has none, whether it is not applicable or not available yet.
 *
 * `id` is the part of RINF's canonical URI that identifies the element. It is the same in all periods of validity.
 * Columns that refer to another element have its `id`.
 */
export async function extractRinf(
  db: DuckDBConnection,
  rinfFile: string,
  outDir: string,
  date: string,
): Promise<string[]> {
  await mkdir(outDir, { recursive: true })
  const tempDir = await mkdtemp(join(tmpdir(), 'rinf-'))
  try {
    await db.run(`SET temp_directory = ${sqlPath(join(tempDir, 'duckdb'))}`)
    const quads = sqlPath(join(tempDir, 'quads.parquet'))
    await convertQuads(db, rinfFile, quads)
    await createGermanTables(db, quads, date)
    return await writeOutput(db, outDir)
  } finally {
    await rm(tempDir, { recursive: true, force: true })
  }
}

async function writeOutput(db: DuckDBConnection, outDir: string): Promise<string[]> {
  const tables: Record<string, string> = {
    operationalPoints: `
      SELECT e.*, p.lat, p.long
      FROM (${pivot('OperationalPoint', OPERATIONAL_POINT_COLUMNS)}) e
      LEFT JOIN (
        SELECT id, any_value(lat) AS lat, any_value(long) AS long FROM operational_point_position GROUP BY id
      ) p USING (id)
      ORDER BY id`,
    operationalPointPositions: `
      SELECT DISTINCT id AS operationalPoint, lineId, km
      FROM operational_point_position WHERE lineId IS NOT NULL
      ORDER BY lineId, km, operationalPoint`,
    sectionsOfLine: `
      SELECT e.*, x.startKm, x.endKm
      FROM (${pivot('SectionOfLine', SECTION_OF_LINE_COLUMNS)}) e LEFT JOIN extent x USING (id)
      ORDER BY lineId, startKm, id`,
    sectionTracks: `
      SELECT e.*, g.gradientProfile
      FROM (${pivot('SectionTrack', SECTION_TRACK_COLUMNS)}) e LEFT JOIN gradient_profile g USING (id)
      ORDER BY id`,
    stationTracks: `${pivot('StationTrack', STATION_TRACK_COLUMNS)} ORDER BY id`,
    platformEdges: `${pivot('PlatformEdge', PLATFORM_EDGE_COLUMNS)} ORDER BY id`,
    tunnels: `
      SELECT e.*, x.startKm, x.endKm
      FROM (${pivot('Tunnel', TUNNEL_COLUMNS)}) e LEFT JOIN extent x USING (id)
      ORDER BY id`,
  }
  const files: string[] = []
  for (const [name, query] of Object.entries(tables)) {
    const file = join(outDir, `${name}.parquet`)
    await db.run(`COPY (${query}) TO ${sqlPath(file)} (FORMAT parquet, COMPRESSION zstd)`)
    files.push(file)
  }
  return files
}

/** Converts the N-Quads file to a Parquet file with the columns s, p, o and g. IRIs lose their angle brackets. */
async function convertQuads(db: DuckDBConnection, rinfFile: string, quads: string): Promise<void> {
  // The order of the lines has no meaning. Keeping it would need much more memory.
  await db.run('SET preserve_insertion_order = false')
  await db.run(`
    COPY (
      SELECT q.s, regexp_extract(q.p, '[^/#]+$') AS p, q.o, q.g
      FROM (
        SELECT regexp_extract(line, '^<([^>]*)> <([^>]*)> (.*) <([^>]*)> \\.$', ['s', 'p', 'o', 'g']) AS q
        FROM read_csv(${sqlPath(rinfFile)}, columns = {'line': 'VARCHAR'}, auto_detect = false, header = false,
          delim = chr(1), quote = '', escape = '', max_line_size = ${MAX_LINE_BYTES}, ignore_errors = true)
      )
      WHERE q.s <> ''
    ) TO ${quads} (FORMAT parquet)`)
  await db.run('SET preserve_insertion_order = true')
}

/** Creates the temporary tables that the output is made from. */
async function createGermanTables(db: DuckDBConnection, quads: string, date: string): Promise<void> {
  const links = new Set(ALL_COLUMNS.flatMap(({ property }) => (property.includes('.') ? [property.split('.')[0]] : [])))
  const properties = new Set([...ALL_COLUMNS.map(({ property }) => property), 'gradientProfile'])
  const statements = [
    // Each infrastructure manager has its own graph. Only some of the objects in it have a country. Most statements say
    // which properties are missing; leaving them out saves much memory.
    `CREATE TEMP TABLE statement AS
     SELECT s, p, if(starts_with(o, '"'), regexp_extract(o, '^"(.*)"', 1), o[2:-2]) AS o
     FROM ${quads}
     WHERE p NOT IN ('notApplicable', 'notYetAvailable', 'label', 'hasGeometry', 'asWKT') AND g IN (
       SELECT c.g FROM ${quads} c JOIN ${quads} t ON t.s = c.s AND t.g = c.g
       WHERE c.p = 'inCountry' AND c.o = '<${COUNTRY}>' AND t.p = 'type' AND t.o LIKE '%/OperationalPoint>'
     )`,
    `CREATE TEMP TABLE label AS
     SELECT s, any_value(regexp_extract(o, '^"(.*)"', 1)) AS label
     FROM ${quads} WHERE p = 'prefLabel' AND o LIKE '%"@en' AND g LIKE '%/graph/rinf/skos'
     GROUP BY s`,
    // The special characters in a canonical URI are encoded twice.
    `CREATE TEMP TABLE canonical AS
     SELECT s, any_value(url_decode(url_decode(regexp_extract(o, '/949/[^/]+/(.*)$', 1)))) AS id
     FROM statement WHERE p = 'canonicalURI' GROUP BY s`,

    `CREATE TEMP TABLE valid AS
     SELECT b.s
     FROM statement b JOIN statement bd ON bd.s = b.o AND bd.p = 'inXSDDate'
     LEFT JOIN statement e ON e.s = b.s AND e.p = 'hasEnd'
     LEFT JOIN statement ed ON ed.s = e.o AND ed.p = 'inXSDDate'
     WHERE b.p = 'hasBeginning' AND bd.o <= '${date}' AND coalesce(ed.o, '9999') >= '${date}'`,
    // The key makes sure that no element has two versions on the date.
    'CREATE TEMP TABLE element (class VARCHAR, id VARCHAR, s VARCHAR, PRIMARY KEY (class, id))',
    `INSERT INTO element
     SELECT DISTINCT
       CASE WHEN class <> 'RunningTrack' THEN class
         WHEN parent.o LIKE '%/949/sectionOfLine/%' THEN 'SectionTrack' ELSE 'StationTrack' END,
       id, s
     FROM (SELECT s, regexp_extract(o, '[^/#]+$') AS class FROM statement WHERE p = 'type')
     JOIN canonical USING (s)
     JOIN statement country USING (s)
     JOIN statement validity USING (s)
     LEFT JOIN statement parent ON parent.s = canonical.s AND parent.p = 'isPartOf'
     WHERE class IN ('OperationalPoint', 'SectionOfLine', 'RunningTrack', 'PlatformEdge', 'Tunnel')
       AND country.p = 'inCountry' AND country.o = '${COUNTRY}'
       AND validity.p = 'validity' AND validity.o IN (FROM valid)`,

    // All properties of the elements and of the objects that are part of their columns, each with its list of values.
    `CREATE TEMP TABLE attribute AS
     WITH own AS (SELECT class, id, p AS property, o FROM element JOIN statement USING (s)),
     all_attributes AS (
       FROM own
       UNION ALL
       SELECT class, id, property || '.' || p, t.o FROM own JOIN statement t ON t.s = own.o
       WHERE property IN (${sqlList(links)})
     )
     SELECT class, a.id, property, list(coalesce(label, c.id, o)) AS vals
     FROM all_attributes a LEFT JOIN label ON label.s = o LEFT JOIN canonical c ON c.s = o
     WHERE property IN (${sqlList(properties)})
     GROUP BY class, a.id, property`,

    // A position is a kilometric post of a line plus an offset in metres.
    `CREATE TEMP TABLE coordinate AS
     SELECT offs.s, line.o AS lineId, round(kilometer.o::DOUBLE + offs.o::DOUBLE / 1000, 3) AS km
     FROM statement offs
     JOIN statement post ON post.s = offs.s AND post.p = 'kmPost'
     JOIN statement kilometer ON kilometer.s = post.o AND kilometer.p = 'kilometer'
     JOIN statement lrs ON lrs.s = post.o AND lrs.p = 'hasLRS'
     JOIN statement line ON line.s = lrs.o AND line.p = 'lineId'
     WHERE offs.p = 'offsetFromKilometricPost'`,
    `CREATE TEMP TABLE point AS
     SELECT r.s, lineId, km, lat, long
     FROM (
       SELECT s, any_value(o) FILTER (p = 'lat')::DOUBLE AS lat,
         any_value(o) FILTER (p = 'long')::DOUBLE AS long,
         any_value(o) FILTER (p = 'hasLrsCoordinate') AS coordinate
       FROM statement WHERE p IN ('lat', 'long', 'hasLrsCoordinate') GROUP BY s
     ) r LEFT JOIN coordinate ON coordinate.s = r.coordinate`,
    `CREATE TEMP TABLE operational_point_position AS
     SELECT id, lineId, km, lat, long
     FROM element e JOIN statement r ON r.s = e.s AND r.p = 'netReference' JOIN point ON point.s = r.o
     WHERE class = 'OperationalPoint'`,
    `CREATE TEMP TABLE extent AS
     SELECT id, s.km AS startKm, e.km AS endKm
     FROM element JOIN statement r ON r.s = element.s AND r.p = 'netReference'
     JOIN statement starts ON starts.s = r.o AND starts.p = 'startsAt' JOIN point s ON s.s = starts.o
     JOIN statement ends ON ends.s = r.o AND ends.p = 'endsAt' JOIN point e ON e.s = ends.o
     WHERE class IN ('SectionOfLine', 'Tunnel')`,
    // For example +4.3(+10.065): 4.3 mm/m from km 10.065
    `CREATE TEMP TABLE gradient_profile AS
     SELECT id, list_sort(list({'km': km, 'gradient': gradient})) AS gradientProfile
     FROM (
       SELECT id, regexp_extract(value, '^([^(]+)', 1)::DOUBLE AS gradient,
         nullif(regexp_extract(value, '\\(([^)]+)', 1), '')::DOUBLE AS km
       FROM (
         SELECT id, unnest(vals) AS value FROM attribute
         WHERE class = 'SectionTrack' AND property = 'gradientProfile'
       )
     ) GROUP BY id`,
  ]
  for (const statement of statements) await db.run(statement)
}

const sqlList = (names: Iterable<string>): string => [...names].map((name) => `'${name}'`).join(', ')

/** A query with one row for each element of [elementClass]: its id and the [columns]. */
function pivot(elementClass: string, columns: Column[]): string {
  const expressions = columns.map(({ name, property, type }) => {
    const values = `properties['${property}']`
    const value = type.endsWith('[]') ? `list_sort(list_distinct(${values}))` : `${values}[1]`
    return `${value}::${type} AS "${name}"`
  })
  // One map for each element is much faster than an aggregate for each column.
  return `
    SELECT id, ${expressions.join(', ')}
    FROM (
      SELECT id, map_from_entries(list({'k': property, 'v': vals})) AS properties
      FROM attribute WHERE class = '${elementClass}' GROUP BY id
    )`
}
