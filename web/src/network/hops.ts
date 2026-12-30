import type { Network } from '../data/model.ts'

/** The path of a hop of a route span: from one stop of its typical stop sequence to the next. */
export interface HopPath {
  /** The nodes of the two stops, in the direction of the route span. */
  from: number
  to: number
  /** The stations in between, where it doesn't stop. */
  passed: number[]
  sections: { line: number; i: number }[]
  /** The sum of the median travel times of the sections. */
  secs: number
}

/** The hops of a route span in order; none if it has no path. */
export function hopPaths({ lines, routeSpans }: Network, routeSpan: number): HopPath[] {
  const { path, stops } = routeSpans[routeSpan]
  const steps = (path ?? []).flatMap(({ line, from, to }) =>
    Array.from({ length: Math.abs(to - from) }, (_, k) => {
      const [start, end] = from < to ? [from + k, from + k + 1] : [from - k, from - k - 1]
      return { line, i: Math.min(start, end), start: lines[line].nodes[start], end: lines[line].nodes[end] }
    }),
  )
  const hops: HopPath[] = []
  let current: HopPath | null = null
  for (const { line, i, start, end } of steps) {
    current ??= { from: start, to: end, passed: [], sections: [], secs: 0 }
    current.to = end
    current.sections.push({ line, i })
    current.secs += lines[line].sections[i].medianSecs
    // No path of a hop passes a station twice, so the first time that it reaches the next stop is where it ends.
    if (end === stops[hops.length + 1]) {
      hops.push(current)
      current = null
    } else {
      current.passed.push(end)
    }
  }
  return hops
}
