import type { MapFile } from '@streckenauslastung/domain'
import { boundsOf } from '../geo/fit.ts'
import { project } from '../geo/project.ts'
import type { Infrastructure, MapSection } from './model.ts'

/** Replaces the references by indexes, projects the coordinates and finds the parallel line sections. */
export function decode({ operationalPoints, lineSections }: MapFile): Infrastructure {
  const points = operationalPoints.map((point) => ({ ...point, position: project(point.lat, point.long) }))
  const indexes = new Map(points.map(({ id }, i) => [id, i]))
  const indexOf = (id: string) => {
    const index = indexes.get(id)
    if (index === undefined) throw new Error(`The data has no operational point ${id}.`)
    return index
  }
  const ends = lineSections.map(({ opStart, opEnd }) => ({ start: indexOf(opStart), end: indexOf(opEnd) }))

  const all = [...lineSections.keys()]
  const bundles = [
    ...Map.groupBy(all, (i) => {
      const { start, end } = ends[i]
      return `${Math.min(start, end)}-${Math.max(start, end)}`
    }).values(),
  ]
  const sections = new Array<MapSection>(lineSections.length)
  bundles.forEach((bundle, index) => {
    bundle.forEach((section, i) => {
      const lane = i - (bundle.length - 1) / 2
      sections[section] = { ...lineSections[section], ...ends[section], bundle: index, lane }
    })
  })

  const { left, right, top, bottom } = boundsOf(points.map(({ position }) => position))
  return {
    points,
    sections,
    bundles,
    lines: Map.groupBy(all, (i) => lineSections[i].lineId),
    corners: [
      { x: left, y: top },
      { x: right, y: bottom },
    ],
  }
}
