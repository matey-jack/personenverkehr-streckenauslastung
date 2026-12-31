// A graph with the shortest paths in it, and the time comparisons, shared by the experiments.

/** A priority queue: pop returns the entry [key, value] with the smallest key. */
class Heap {
  #entries = []
  get size() {
    return this.#entries.length
  }
  push(key, value) {
    const a = this.#entries
    a.push([key, value])
    for (let i = a.length - 1; i; ) {
      const parent = (i - 1) >> 1
      if (a[parent][0] <= a[i][0]) break
      ;[a[parent], a[i]] = [a[i], a[parent]]
      i = parent
    }
  }
  pop() {
    const a = this.#entries
    const top = a[0]
    const last = a.pop()
    if (a.length) {
      a[0] = last
      for (let i = 0; ; ) {
        let least = i
        for (const child of [2 * i + 1, 2 * i + 2]) if (child < a.length && a[child][0] < a[least][0]) least = child
        if (least === i) break
        ;[a[least], a[i]] = [a[i], a[least]]
        i = least
      }
    }
    return top
  }
}

/**
 * An undirected graph whose nodes are numbers. An edge has the attributes secs (travel time), km, inner (the
 * nodes that it passes, if it stands for several line sections in a row), and onlyLongDistance.
 */
export class Graph {
  constructor(nodeCount) {
    this.edgesFrom = Array.from({ length: nodeCount }, () => [])
    this.edgeCount = 0
    this.dist = new Float64Array(nodeCount)
    this.via = new Array(nodeCount)
  }

  addEdge(a, b, { secs, km, inner = [], onlyLongDistance = false }) {
    const id = this.edgeCount++
    this.edgesFrom[a].push({ id, from: a, to: b, secs, km, inner, onlyLongDistance })
    this.edgesFrom[b].push({ id, from: b, to: a, secs, km, inner, onlyLongDistance })
    return id
  }

  /** The edges of the path with the least [cost] (a function of the edge); null if there is none up to [max]. */
  shortest(a, b, cost, { bannedNodes = new Set(), bannedEdges = new Set(), max = Infinity } = {}) {
    const { dist, via } = this
    dist.fill(Infinity)
    dist[a] = 0
    const queue = new Heap()
    queue.push(0, a)
    while (queue.size) {
      const [soFar, node] = queue.pop()
      if (soFar > dist[node]) continue
      if (node === b) {
        const edges = []
        for (let at = b; at !== a; at = via[at].from) edges.push(via[at])
        return edges.reverse()
      }
      for (const edge of this.edgesFrom[node]) {
        if (bannedEdges.has(edge.id) || bannedNodes.has(edge.to)) continue
        const next = soFar + cost(edge)
        if (next < dist[edge.to] && next <= max) {
          dist[edge.to] = next
          via[edge.to] = edge
          queue.push(next, edge.to)
        }
      }
    }
    return null
  }

  /** The [count] paths with the least [cost] that pass no node twice, cheapest first (Yen's algorithm). */
  shortestPaths(a, b, count, cost) {
    const total = (edges) => edges.reduce((sum, edge) => sum + cost(edge), 0)
    const key = (edges) => edges.map((edge) => edge.id).join()
    const first = this.shortest(a, b, cost)
    if (!first) return []
    const found = [first]
    const seen = new Set([key(first)])
    const waiting = []
    while (found.length < count) {
      const last = found.at(-1)
      const bannedNodes = new Set()
      for (let i = 0; i < last.length; i++) {
        const root = last.slice(0, i)
        const sameRoot = found.filter((path) => path.length > i && root.every((edge, j) => edge.id === path[j].id))
        const bannedEdges = new Set(sameRoot.map((path) => path[i].id))
        const rest = this.shortest(last[i].from, b, cost, { bannedNodes, bannedEdges })
        const path = rest && [...root, ...rest]
        if (path && !seen.has(key(path))) {
          seen.add(key(path))
          waiting.push([total(path), path])
        }
        bannedNodes.add(last[i].from)
      }
      if (!waiting.length) break
      let least = 0
      waiting.forEach(([sum], i) => {
        if (sum < waiting[least][0]) least = i
      })
      found.push(waiting.splice(least, 1)[0][1])
    }
    return found
  }
}

/**
 * A graph of the line sections [sections], which are { a, b, secs, km }. All sections between two nodes that are in the
 * set [ends] or have more or less than two neighbours become one edge. This makes the search for paths much faster.
 */
export function contractedGraph(nodeCount, sections, ends) {
  const sectionsAt = Array.from({ length: nodeCount }, () => [])
  for (const section of sections) {
    sectionsAt[section.a].push(section)
    sectionsAt[section.b].push(section)
  }
  const isEnd = (node) => ends.has(node) || sectionsAt[node].length !== 2
  const graph = new Graph(nodeCount)
  const done = new Set()
  for (let start = 0; start < nodeCount; start++) {
    if (!isEnd(start)) continue
    for (const first of sectionsAt[start]) {
      if (done.has(first)) continue
      const inner = []
      let [node, section, secs, km] = [start, first, 0, 0]
      while (true) {
        done.add(section)
        secs += section.secs
        km += section.km
        node = section.a === node ? section.b : section.a
        if (isEnd(node)) break
        inner.push(node)
        section = sectionsAt[node].find((other) => other !== section)
      }
      if (node !== start) graph.addEdge(start, node, { secs, km, inner })
    }
  }
  return graph
}

/** A path of [edges] with its travel time, length, the nodes it passes and how many these are, without both ends. */
export function pathOf(edges) {
  const between = edges.flatMap((edge, i) => (i < edges.length - 1 ? [...edge.inner, edge.to] : edge.inner))
  return {
    edges,
    secs: edges.reduce((sum, edge) => sum + edge.secs, 0),
    km: edges.reduce((sum, edge) => sum + edge.km, 0),
    between: new Set(between),
    count: between.length,
  }
}

/**
 * How a hop of [hopSecs] compares with a path of [pathSecs] with [count] stations in between, with the default limits
 * of SavingLimits.kt: 'too fast', 'rather fast', 'fits', 'rather slow' or 'too slow'.
 */
export function compare(hopSecs, pathSecs, count) {
  const upperLimit = (share, perStation, secs) => Math.min(share * hopSecs + perStation * count, pathSecs / 2) + secs
  const saving = pathSecs - hopSecs
  if (saving > upperLimit(0.33, 180, 90)) return 'too fast'
  if (saving > upperLimit(0.15, 120, 60)) return 'rather fast'
  if (saving >= Math.min(30 * count, pathSecs / 2) - 90) return 'fits'
  if (-saving <= 0.33 * pathSecs + 90) return 'rather slow'
  return 'too slow'
}

/** The travel time without stopping that the pipeline estimates for a path, see Paths.kt: 90 s less per station. */
export const estimate = (path) => Math.max(path.secs / 2, path.secs - 90 * path.count)
