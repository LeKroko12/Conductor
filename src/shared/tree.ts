import type { Team, TeamEdge, TeamNode } from './types'
import { isRole, needsModel } from './flows'

/**
 * Ein Team ist ein gerichteter Graph ohne Kreise: Jede Box kann mehrere Eingänge
 * und mehrere Ausgänge haben. Ergebnisse fließen entlang der Pfeile.
 */
export type TreeError = 'empty' | 'noStart' | 'startNotRole' | 'cycle' | 'missingModel'

type Graph = Pick<Team, 'nodes' | 'edges'>

export function successors(g: Graph, id: string): TeamNode[] {
  const ids = new Set(g.edges.filter((e) => e.source === id).map((e) => e.target))
  return g.nodes.filter((n) => ids.has(n.id))
}

export function predecessors(g: Graph, id: string): TeamNode[] {
  const ids = new Set(g.edges.filter((e) => e.target === id).map((e) => e.source))
  return g.nodes.filter((n) => ids.has(n.id))
}

/** Boxen ohne Eingang – hier startet die Anfrage. */
export function findStarts(g: Graph): TeamNode[] {
  const targets = new Set(g.edges.map((e) => e.target))
  return g.nodes.filter((n) => !targets.has(n.id))
}

/** Boxen ohne Ausgang – ihr Ergebnis ist die Antwort. */
export function findEnds(g: Graph): TeamNode[] {
  const sources = new Set(g.edges.map((e) => e.source))
  return g.nodes.filter((n) => !sources.has(n.id))
}

/** Die Leitung = oberste Start-Box (wird im Plan-Modus allein genutzt). */
export function findLead(g: Graph): TeamNode | undefined {
  return findStarts(g)
    .filter((n) => isRole(n.role))
    .sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x)[0]
}

/** Darf die Verbindung source → target entstehen? (kein Doppel, kein Kreis) */
export function canConnect(edges: TeamEdge[], source: string, target: string): boolean {
  if (source === target) return false
  if (edges.some((e) => e.source === source && e.target === target)) return false
  // Ist source von target aus erreichbar? Dann entstünde ein Kreis.
  const stack = [target]
  const seen = new Set<string>()
  while (stack.length) {
    const cur = stack.pop()!
    if (cur === source) return false
    if (seen.has(cur)) continue
    seen.add(cur)
    edges.filter((e) => e.source === cur).forEach((e) => stack.push(e.target))
  }
  return true
}

/** Topologische Reihenfolge (Kahn). Gibt null zurück, wenn es einen Kreis gibt. */
export function topoOrder(g: Graph): TeamNode[] | null {
  const indeg = new Map(g.nodes.map((n) => [n.id, 0]))
  g.edges.forEach((e) => indeg.set(e.target, (indeg.get(e.target) ?? 0) + 1))
  const byPos = (a: TeamNode, b: TeamNode): number => a.position.y - b.position.y || a.position.x - b.position.x
  const queue = g.nodes.filter((n) => indeg.get(n.id) === 0).sort(byPos)
  const out: TeamNode[] = []
  while (queue.length) {
    const n = queue.shift()!
    out.push(n)
    for (const s of successors(g, n.id).sort(byPos)) {
      const d = (indeg.get(s.id) ?? 0) - 1
      indeg.set(s.id, d)
      if (d === 0) queue.push(s)
    }
  }
  return out.length === g.nodes.length ? out : null
}

export function validateTeam(g: Graph): TreeError[] {
  if (g.nodes.length === 0) return ['empty']
  const errors = new Set<TreeError>()
  const starts = findStarts(g)
  if (starts.length === 0) errors.add('noStart')
  if (starts.some((n) => !isRole(n.role))) errors.add('startNotRole')
  if (!topoOrder(g)) errors.add('cycle')
  if (g.nodes.some((n) => needsModel(n.role) && !n.model)) errors.add('missingModel')
  return [...errors]
}
