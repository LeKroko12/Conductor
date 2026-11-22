import { ROLE_MAP } from '@shared/roles'
import { isFlow } from '@shared/flows'
import { findEnds, findLead, successors, validateTeam } from '@shared/tree'
import type { ChatTurn, RunLog, RunNodeState, Team, TeamNode } from '@shared/types'
import {
  bundle,
  delegatePrompt,
  executePrompt,
  extractJson,
  goalFromHistory,
  loopPrompt,
  nodeName,
  planPrompt,
  reviewPrompt,
  switchPrompt,
  synthesizePrompt,
  systemFor,
  taskText,
  teamOverview,
  type Packet
} from './prompts'

export type CallFn = (
  node: TeamNode,
  system: string,
  prompt: string,
  onToken?: (t: string) => void
) => Promise<string>

export interface ApprovalAnswer {
  approved: boolean
  comment?: string
}

export interface RunDeps {
  call: CallFn
  emit: (state: RunNodeState) => void
  signal: AbortSignal
  /** Freigabe-Box: fragt den Nutzer und wartet auf seine Antwort */
  requestApproval?: (nodeId: string, label: string, content: string) => Promise<ApprovalAnswer>
  /** gleichzeitige Modellaufrufe */
  concurrency?: number
  /** Wie oft Tester/Reviewer zurückschicken dürfen */
  maxReviewRounds?: number
  /** Pause-Funktion (für Tests austauschbar) */
  sleep?: (ms: number) => Promise<void>
}

export class StoppedByUser extends Error {}

/** Was über einen Pfeil fließt: Inhalt oder „übersprungen“ */
type EdgeValue = { skip: true } | { skip: false; content: string }

interface DelegationPlan {
  plan?: string
  subtasks?: { memberId?: string; task?: string }[]
}
interface ReviewVerdict {
  approved?: boolean
  notes?: string
  rejections?: { memberId?: string; feedback?: string }[]
}
interface LoopVerdict {
  met?: boolean
  feedback?: { memberId?: string; feedback?: string }[]
}

/** Einfache Zählsperre für gleichzeitige Modellaufrufe */
class Limiter {
  private active = 0
  private queue: (() => void)[] = []
  constructor(private max: number) {}
  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.max) await new Promise<void>((r) => this.queue.push(r))
    this.active++
    try {
      return await fn()
    } finally {
      this.active--
      this.queue.shift()?.()
    }
  }
}

class TeamRun {
  log: RunLog
  private edgeVals = new Map<string, EdgeValue>()
  private outputs = new Map<string, string>()
  private tasks = new Map<string, string>()
  private started = new Map<string, Promise<void>>()
  private limiter: Limiter
  private goal: string
  private singleEnd: string | null

  constructor(
    private team: Team,
    private d: RunDeps,
    history: ChatTurn[],
    private onToken?: (t: string) => void
  ) {
    this.log = { teamId: team.id, nodes: {} }
    this.limiter = new Limiter(d.concurrency ?? 3)
    this.goal = goalFromHistory(history)
    const ends = findEnds(team)
    this.singleEnd = ends.length === 1 ? ends[0].id : null
    for (const n of team.nodes) this.set(n.id, { status: 'idle' })
  }

  set(nodeId: string, patch: Partial<RunNodeState>): void {
    const state = { ...(this.log.nodes[nodeId] ?? { nodeId, status: 'idle' }), ...patch, nodeId }
    this.log.nodes[nodeId] = state
    this.d.emit(state)
  }

  private node(id: string): TeamNode {
    return this.team.nodes.find((n) => n.id === id)!
  }

  private check(): void {
    if (this.d.signal.aborted) throw new Error('aborted')
  }

  private async call(node: TeamNode, prompt: string, onToken?: (t: string) => void): Promise<string> {
    this.check()
    return this.limiter.run(async () => {
      this.check()
      this.set(node.id, { status: 'working' })
      try {
        return await this.d.call(node, systemFor(node), prompt, onToken)
      } catch (e) {
        this.set(node.id, { status: 'error', output: e instanceof Error ? e.message : String(e) })
        throw e
      }
    })
  }

  /** Eingänge einer Box (null = Start-Box ohne Eingang) */
  private inputs(id: string): { packets: Packet[] | null; allSkipped: boolean } {
    const incoming = this.team.edges.filter((e) => e.target === id)
    if (incoming.length === 0) return { packets: null, allSkipped: false }
    const packets: Packet[] = []
    for (const e of incoming) {
      const v = this.edgeVals.get(e.id)
      if (v && !v.skip) packets.push({ fromId: e.source, fromName: nodeName(this.node(e.source)), content: v.content })
    }
    return { packets, allSkipped: packets.length === 0 }
  }

  private send(id: string, content: string, onlyTo?: Set<string>): void {
    for (const e of this.team.edges.filter((x) => x.source === id)) {
      this.edgeVals.set(e.id, onlyTo && !onlyTo.has(e.target) ? { skip: true } : { skip: false, content })
    }
  }

  private sendPerTarget(id: string, contents: Map<string, string>): void {
    for (const e of this.team.edges.filter((x) => x.source === id)) {
      const c = contents.get(e.target)
      this.edgeVals.set(e.id, c === undefined ? { skip: true } : { skip: false, content: c })
    }
  }

  /** Startet eine Box, sobald alle Vorgänger fertig sind (jede Box läuft genau einmal). */
  run(id: string): Promise<void> {
    let p = this.started.get(id)
    if (!p) {
      const preds = [...new Set(this.team.edges.filter((e) => e.target === id).map((e) => e.source))]
      p = (async () => {
        if (preds.length) this.set(id, { status: 'waiting' })
        await Promise.all(preds.map((x) => this.run(x)))
        await this.execute(this.node(id))
      })()
      this.started.set(id, p)
    }
    return p
  }

  private async execute(node: TeamNode): Promise<void> {
    this.check()
    const { packets, allSkipped } = this.inputs(node.id)
    if (allSkipped) {
      this.set(node.id, { status: 'skipped' })
      this.send(node.id, '', new Set())
      return
    }
    const task = taskText(this.goal, packets)
    this.tasks.set(node.id, task)
    this.set(node.id, { task })
    const targets = successors(this.team, node.id)
    const stream = this.singleEnd === node.id ? this.onToken : undefined

    if (isFlow(node.role)) return this.executeFlow(node, packets ?? [], targets)

    const role = ROLE_MAP[node.role]
    let output: string

    if (role.delegates && targets.length > 0) {
      const raw = await this.call(node, delegatePrompt(task, targets))
      const parsed = extractJson<DelegationPlan>(raw)
      const byId = new Map(targets.map((t) => [t.id, t]))
      const contents = new Map<string, string>()
      for (const s of parsed?.subtasks ?? []) {
        if (s.memberId && s.task && byId.has(s.memberId)) {
          const prev = contents.get(s.memberId)
          contents.set(s.memberId, prev ? `${prev}\n\n${s.task}` : s.task)
        }
      }
      if (contents.size === 0) {
        // Keine verwertbare Aufteilung: alle bekommen die ganze Ausgabe
        targets.forEach((t) => contents.set(t.id, raw))
      }
      output = parsed?.plan ?? raw
      this.outputs.set(node.id, output)
      this.sendPerTarget(node.id, contents)
    } else if (role.reviews && packets && packets.length > 0) {
      const { final, notes } = await this.review(node, packets)
      output = bundle(final)
      this.outputs.set(node.id, output)
      this.send(node.id, output)
      this.set(node.id, { status: 'done', output: notes || output })
      return
    } else {
      output = await this.call(node, executePrompt(task), stream)
      this.outputs.set(node.id, output)
      this.send(node.id, output)
    }
    this.set(node.id, { status: 'done', output })
  }

  /** Tester/Reviewer: prüfen, ggf. zurückschicken, erneut prüfen */
  private async review(node: TeamNode, packets: Packet[]): Promise<{ final: Packet[]; notes: string }> {
    const rounds = this.d.maxReviewRounds ?? 2
    let current = packets
    let notes = ''
    for (let round = 0; round <= rounds; round++) {
      const raw = await this.call(node, reviewPrompt(this.goal, current))
      const verdict = extractJson<ReviewVerdict>(raw)
      notes = verdict?.notes ?? raw
      const rejections = (verdict?.rejections ?? []).filter(
        (r) => r.memberId && r.feedback && current.some((p) => p.fromId === r.memberId)
      )
      const approved = !verdict || verdict.approved !== false || rejections.length === 0
      if (approved || round === rounds) break
      this.set(node.id, { status: 'waiting', output: notes })
      current = await this.redo(current, rejections as { memberId: string; feedback: string }[])
    }
    return { final: current, notes }
  }

  /** Lässt die genannten Vorgänger mit Feedback nachbessern und liefert die neuen Eingänge. */
  private async redo(packets: Packet[], feedback: { memberId: string; feedback: string }[]): Promise<Packet[]> {
    return Promise.all(
      packets.map(async (p) => {
        const fb = feedback.find((f) => f.memberId === p.fromId)
        if (!fb) return p
        const improved = await this.rerun(p.fromId, fb.feedback)
        return improved === null ? p : { ...p, content: improved }
      })
    )
  }

  /** Führt eine Box mit Feedback erneut aus. null = diese Box kann nicht nachbessern. */
  private async rerun(id: string, feedback: string): Promise<string | null> {
    const node = this.node(id)
    const prev = this.outputs.get(id)
    const task = this.tasks.get(id)
    if (prev === undefined || task === undefined) return null
    if (node.role === 'wait') {
      // Warten-Box: Feedback an ihre Vorgänger weiterreichen und neu bündeln
      const { packets } = this.inputs(id)
      if (!packets?.length) return null
      const improved = await this.redo(
        packets,
        packets.map((p) => ({ memberId: p.fromId, feedback }))
      )
      const out = bundle(improved)
      this.outputs.set(id, out)
      this.send(id, out)
      return out
    }
    if (isFlow(node.role) || ROLE_MAP[node.role].delegates || ROLE_MAP[node.role].reviews) return null
    this.set(id, { status: 'rejected', output: feedback })
    const out = await this.call(node, executePrompt(task, feedback, prev))
    this.outputs.set(id, out)
    // nur Ausgänge aktualisieren, die nicht übersprungen wurden
    for (const e of this.team.edges.filter((x) => x.source === id)) {
      const v = this.edgeVals.get(e.id)
      if (!v || !v.skip) this.edgeVals.set(e.id, { skip: false, content: out })
    }
    this.set(id, { status: 'done', output: out })
    return out
  }

  private async executeFlow(node: TeamNode, packets: Packet[], targets: TeamNode[]): Promise<void> {
    const label = nodeName(node)
    switch (node.role) {
      case 'wait': {
        const delay = Math.max(0, node.config?.delaySec ?? 0)
        if (delay > 0) {
          this.set(node.id, { status: 'working' })
          await (this.d.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms))))(delay * 1000)
          this.check()
        }
        const out = bundle(packets)
        this.outputs.set(node.id, out)
        this.send(node.id, out)
        this.set(node.id, { status: 'done', output: out })
        return
      }
      case 'approval': {
        const content = bundle(packets)
        if (!this.d.requestApproval) throw new Error('Freigabe nicht möglich')
        this.set(node.id, { status: 'awaiting' })
        const answer = await this.d.requestApproval(node.id, label, content)
        this.check()
        if (!answer.approved) {
          this.set(node.id, { status: 'rejected', output: answer.comment })
          throw new StoppedByUser(answer.comment || '')
        }
        const out = answer.comment?.trim()
          ? `${content}\n\n---\nNote from the user: ${answer.comment.trim()}`
          : content
        this.outputs.set(node.id, out)
        this.send(node.id, out)
        this.set(node.id, { status: 'done', output: answer.comment || undefined })
        return
      }
      case 'loop': {
        const max = Math.max(1, node.config?.maxRounds ?? 3)
        let current = packets
        let note = ''
        for (let round = 0; round < max; round++) {
          const raw = await this.call(node, loopPrompt(this.goal, node.config?.criterion ?? '', current))
          const v = extractJson<LoopVerdict>(raw)
          const met = !v || v.met !== false
          note = `${round + 1}/${max}: ${met ? '✓' : '✗'}`
          this.set(node.id, { output: note })
          if (met || round === max - 1) break
          const fb = (v?.feedback ?? []).filter((f) => f.memberId && f.feedback) as {
            memberId: string
            feedback: string
          }[]
          // Ohne gezieltes Feedback: alle Vorgänger nachbessern lassen
          const list = fb.length ? fb : current.map((p) => ({ memberId: p.fromId, feedback: raw }))
          this.set(node.id, { status: 'waiting' })
          current = await this.redo(current, list)
        }
        const out = bundle(current)
        this.outputs.set(node.id, out)
        this.send(node.id, out)
        this.set(node.id, { status: 'done', output: note })
        return
      }
      case 'switch': {
        const content = bundle(packets)
        let chosen = new Set(targets.map((t) => t.id))
        let reason = ''
        if (targets.length > 1) {
          const raw = await this.call(node, switchPrompt(this.goal, packets, targets))
          const v = extractJson<{ targets?: string[]; reason?: string }>(raw)
          const valid = (v?.targets ?? []).filter((id) => targets.some((t) => t.id === id))
          if (valid.length) chosen = new Set(valid)
          reason = v?.reason ?? ''
        }
        this.outputs.set(node.id, content)
        this.send(node.id, content, chosen)
        const names = targets.filter((t) => chosen.has(t.id)).map(nodeName).join(', ')
        this.set(node.id, { status: 'done', output: `→ ${names}${reason ? `\n${reason}` : ''}` })
        return
      }
    }
  }

  async start(): Promise<string> {
    await Promise.all(this.team.nodes.map((n) => this.run(n.id)))
    const ends = findEnds(this.team).filter((n) => this.log.nodes[n.id]?.status !== 'skipped')
    const results: Packet[] = ends
      .map((n) => ({ fromId: n.id, fromName: nodeName(n), content: this.outputs.get(n.id) ?? '' }))
      .filter((p) => p.content.trim())
    if (results.length === 1) {
      // Bei Ablauf-Boxen am Ende wurde nichts gestreamt → jetzt ausgeben
      const end = this.node(results[0].fromId)
      if (this.onToken && (isFlow(end.role) || ROLE_MAP[end.role].delegates || ROLE_MAP[end.role].reviews)) {
        this.onToken(results[0].content)
      }
      return results[0].content
    }
    if (results.length === 0) return ''
    // Mehrere Endergebnisse: die Leitung fasst zusammen
    const lead = findLead(this.team)!
    const out = await this.call(lead, synthesizePrompt(this.goal, results), this.onToken)
    this.set(lead.id, { status: 'done' })
    return out
  }
}

export function assertRunnable(team: Team): TeamNode {
  const errors = validateTeam(team)
  if (errors.length) throw new Error(`Das Team ist unvollständig (${errors.join(', ')}). Bitte im Team-Editor korrigieren.`)
  return findLead(team)!
}

/** Normaler Modus: Die Anfrage fließt durch das ganze Team. */
export async function runTeam(
  team: Team,
  history: ChatTurn[],
  deps: RunDeps,
  onToken?: (t: string) => void
): Promise<{ content: string; log: RunLog }> {
  assertRunnable(team)
  const run = new TeamRun(team, deps, history, onToken)
  const content = await run.start()
  return { content, log: run.log }
}

/** Plan-Modus: Nur die Leitung (oberste Box) wird aufgerufen. */
export async function planTeam(
  team: Team,
  history: ChatTurn[],
  deps: RunDeps,
  onToken?: (t: string) => void
): Promise<{ content: string; log: RunLog }> {
  const lead = assertRunnable(team)
  const run = new TeamRun(team, deps, history)
  run.set(lead.id, { status: 'working', task: 'Plan' })
  const prompt = planPrompt(goalFromHistory(history), teamOverview(team))
  try {
    const content = await deps.call(lead, systemFor(lead), prompt, onToken)
    run.set(lead.id, { status: 'done', output: content })
    return { content, log: run.log }
  } catch (e) {
    run.set(lead.id, { status: 'error', output: e instanceof Error ? e.message : String(e) })
    throw e
  }
}
