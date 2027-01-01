import type { LineSection, MapFile, OperationalPoint } from '@streckenauslastung/domain'

const point = (id: string, opName: string, opType: string, lat: number, long: number): OperationalPoint => ({
  id,
  opName,
  opType,
  lat,
  long,
})

const section = (lineId: string, opStart: string, opEnd: string, properties: Partial<LineSection>): LineSection => ({
  id: `${lineId}_${opStart}_${opEnd}`,
  lineId,
  opStart,
  opEnd,
  lengthOfSectionOfLine: 10,
  trackCount: 2,
  maximumPermittedSpeed: 160,
  contactLineSystemType: 'Overhead contact line (OCL)',
  ...properties,
})

/**
 * A map with the special cases. The operational points A, B and C are from west to east. Line 1000 goes from A by B to C.
 * Line 2000 is parallel to it between A and B, in the opposite direction. The switch is at the same place as B.
 */
export const smallMap: MapFile = {
  operationalPoints: [
    point('A', 'Münster Hbf', 'station', 51, 10),
    point('B', 'Fürth Abzw', 'junction', 51, 10.5),
    point('C', 'Neu Münster', 'passenger stop', 51, 11),
    point('S', 'Münster Weiche', 'switch', 51, 10.5),
  ],
  lineSections: [
    section('1000', 'A', 'B', {}),
    section('1000', 'B', 'C', {}),
    section('2000', 'B', 'A', {
      trackCount: 1,
      maximumPermittedSpeed: null,
      contactLineSystemType: 'Not electrified',
    }),
  ],
}
