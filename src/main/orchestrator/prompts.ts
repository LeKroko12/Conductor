import { ROLE_MAP } from '@shared/roles'
import { isFlow, kindInfo } from '@shared/flows'
import { successors, topoOrder } from '@shared/tree'
import type { ChatTurn, Team, TeamNode } from '@shared/types'

const LANG = "Always answer in the same language as the user's original request."

export function nodeName(n: TeamNode): string {
  return n.label?.trim() || kindInfo(n.role).name.en
}

export function systemFor(n: TeamNode): string {
  let s: string
  if (isFlow(n.role)) {
    s = 'You are a strict, neutral judge inside an AI team workflow. You only evaluate and decide; you never do the work yourself.'
  } else {
    s = ROLE_MAP[n.role].prompt
  }
  s += `\n${LANG}`
  if (n.extraPrompt?.trim()) s += `\n\nAdditional instructions for you:\n${n.extraPrompt.trim()}`
  return s
}

/** Verlauf → eine Aufgabenbeschreibung für die Start-Boxen. */
export function goalFromHistory(history: ChatTurn[]): string {
  const last = history[history.length - 1]?.content ?? ''
  const earlier = history.slice(0, -1)
  if (!earlier.length) return last
  const convo = earlier.map((m) => `[${m.role}]\n${m.content}`).join('\n\n')
  return `<conversation_so_far>\n${convo}\n</conversation_so_far>\n\nCurrent request:\n${last}`
}

export interface Packet {
  fromId: string
  fromName: string
  content: string
}

export function formatPackets(packets: Packet[]): string {
  return packets
    .map((p) => `<input from_id="${p.fromId}" from="${p.fromName}">\n${p.content}\n</input>`)
    .join('\n\n')
}

/** Mehrere Eingänge zu einem Text bündeln (ein Eingang bleibt unverändert). */
export function bundle(packets: Packet[]): string {
  if (packets.length === 1) return packets[0].content
  return packets.map((p) => `## ${p.fromName}\n\n${p.content}`).join('\n\n')
}

function describe(n: TeamNode): string {
  const k = kindInfo(n.role)
  const extra = n.extraPrompt?.trim() ? ` – focus: ${n.extraPrompt.trim()}` : ''
  return `- id "${n.id}": ${nodeName(n)} (${k.name.en}: ${k.description.en})${extra}`
}

/** Aufgabe einer Box: Start-Boxen bekommen das Ziel, andere die Eingänge ihrer Vorgänger. */
export function taskText(goal: string, packets: Packet[] | null): string {
  if (!packets) return goal
  return `Overall goal of the team (for context):\n${goal}\n\nWhat you received from the previous team members:\n${formatPackets(packets)}`
}

export function delegatePrompt(task: string, targets: TeamNode[]): string {
  return `${task}

Your work is passed on to these team members:
${targets.map(describe).join('\n')}

Plan the work and give each team member who is useful one self-contained subtask. Each subtask must contain all context the member needs, because they cannot see this conversation. You may leave members out if they are not needed.

Reply with ONLY a JSON object, no other text:
{"plan": "<short description of your approach>", "subtasks": [{"memberId": "<id>", "task": "<detailed subtask>"}]}`
}

export function executePrompt(task: string, feedback?: string, previous?: string): string {
  let p = `${task}\n\nDo your part now and deliver the finished result.`
  if (feedback && previous) {
    p += `\n\nYour previous result:\n<previous>\n${previous}\n</previous>\n\nIt was sent back with this feedback:\n${feedback}\n\nDeliver an improved, complete result.`
  }
  return p
}

export function reviewPrompt(goal: string, packets: Packet[]): string {
  return `Overall goal of the team:\n${goal}

Results to check:
${formatPackets(packets)}

Check every result. Reply with ONLY a JSON object, no other text:
{"approved": true|false, "notes": "<short overall assessment>", "rejections": [{"memberId": "<from_id>", "feedback": "<what exactly must be fixed>"}]}
Only reject results with real problems.`
}

export function loopPrompt(goal: string, criterion: string, packets: Packet[]): string {
  return `Overall goal of the team:\n${goal}

Condition that must be met:\n${criterion || 'The results completely and correctly fulfil the overall goal.'}

Results:
${formatPackets(packets)}

Is the condition met? Reply with ONLY a JSON object, no other text:
{"met": true|false, "feedback": [{"memberId": "<from_id>", "feedback": "<what must change so the condition is met>"}]}`
}

export function switchPrompt(goal: string, packets: Packet[], targets: TeamNode[]): string {
  return `Overall goal of the team:\n${goal}

Current results:
${formatPackets(packets)}

Possible next team members:
${targets.map(describe).join('\n')}

Decide which of them should receive these results next. Choose at least one. Reply with ONLY a JSON object, no other text:
{"targets": ["<id>", ...], "reason": "<short reason>"}`
}

export function synthesizePrompt(goal: string, packets: Packet[]): string {
  return `Overall goal of the team:\n${goal}

Final results from your team:
${formatPackets(packets)}

Combine everything into one complete, polished answer for the user. Do not mention the internal team process unless it helps.`
}

/** Beschreibt den ganzen Ablauf – für den Plan-Modus. */
export function teamOverview(team: Team): string {
  const order = topoOrder(team) ?? team.nodes
  return order
    .map((n) => {
      const k = kindInfo(n.role)
      const next = successors(team, n.id).map(nodeName)
      const model = n.model ? ` [${n.model.model}]` : ''
      return `- ${nodeName(n)} (${k.name.en})${model}: ${k.description.en}${next.length ? `\n  → passes its result to: ${next.join(', ')}` : '\n  → final step'}`
    })
    .join('\n')
}

export function planPrompt(goal: string, overview: string): string {
  return `${goal}

---
PLAN MODE: Do NOT execute anything and do not write the final result yet. Create a clear, step-by-step plan for how your team would solve this request.

Your team workflow (you are the lead at the top):
${overview}

Your plan should contain:
1. A short understanding of the goal and any open questions or assumptions.
2. The steps, and which team member would do what.
3. How the results will be checked and combined.

Write it in readable Markdown.`
}

/** Erstes JSON-Objekt aus einer Modellantwort lesen (toleriert Codeblöcke und Text drumherum). */
export function extractJson<T>(text: string): T | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/)
  for (const c of [fenced?.[1], text]) {
    if (!c) continue
    const start = c.indexOf('{')
    const end = c.lastIndexOf('}')
    if (start < 0 || end <= start) continue
    try {
      return JSON.parse(c.slice(start, end + 1)) as T
    } catch {
      /* nächster Versuch */
    }
  }
  return null
}
