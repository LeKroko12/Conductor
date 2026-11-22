import { describe, expect, it } from 'vitest'
import { planTeam, runTeam, StoppedByUser, type CallFn, type RunDeps } from '../src/main/orchestrator/runTeam'
import type { NodeKind, Team, TeamEdge, TeamNode } from '../src/shared/types'

let y = 0
const n = (id: string, role: NodeKind, config?: TeamNode['config']): TeamNode => ({
  id,
  role,
  model: { provider: 'claude-cli', model: 'm' },
  effort: 'low',
  config,
  position: { x: 0, y: y++ }
})
const e = (source: string, target: string): TeamEdge => ({ id: `${source}>${target}`, source, target })
const team = (nodes: TeamNode[], edges: TeamEdge[]): Team => ({ id: 't', name: 'T', nodes, edges, updatedAt: 0 })

const history = [{ role: 'user' as const, content: 'Baue eine Todo-App' }]
const isDelegation = (p: string): boolean => p.includes('"subtasks"')

function deps(call: CallFn, extra: Partial<RunDeps> = {}) {
  const events: string[] = []
  const d: RunDeps = {
    call,
    emit: (s) => events.push(`${s.nodeId}:${s.status}`),
    signal: new AbortController().signal,
    sleep: async () => {},
    ...extra
  }
  return { events, d }
}

/** Architekt → 2 Arbeiter → Tester (beide Eingänge) → Zusammenfasser */
function pipeline(): Team {
  y = 0
  return team(
    [n('arch', 'architect'), n('w1', 'worker'), n('w2', 'worker'), n('test', 'tester'), n('sum', 'summarizer')],
    [e('arch', 'w1'), e('arch', 'w2'), e('w1', 'test'), e('w2', 'test'), e('test', 'sum')]
  )
}

describe('runTeam (Graph)', () => {
  it('flows through delegation, multi-input review and the end box', async () => {
    const calls: string[] = []
    const seen: Record<string, string> = {}
    const call: CallFn = async (node, _s, prompt) => {
      calls.push(node.id)
      seen[node.id] = prompt
      if (node.id === 'arch')
        return JSON.stringify({ plan: 'split', subtasks: [{ memberId: 'w1', task: 'Frontend' }, { memberId: 'w2', task: 'Backend' }] })
      if (node.id === 'test') return '{"approved": true, "notes": "ok"}'
      if (node.id === 'sum') return 'FINAL'
      return `result of ${node.id}`
    }
    const { d } = deps(call)
    const out = await runTeam(pipeline(), history, d)
    expect(out.content).toBe('FINAL')
    expect(calls).toEqual(['arch', 'w1', 'w2', 'test', 'sum'])
    expect(seen.w1).toContain('Frontend')
    expect(seen.test).toContain('result of w1')
    expect(seen.test).toContain('result of w2')
    expect(seen.sum).toContain('result of w2')
  })

  it('sends rejected work back to the right worker', async () => {
    let reviews = 0
    const calls: string[] = []
    const call: CallFn = async (node, _s, prompt) => {
      calls.push(node.id)
      if (node.id === 'arch') return '```json\n{"plan":"p","subtasks":[{"memberId":"w1","task":"A"},{"memberId":"w2","task":"B"}]}\n```'
      if (node.id === 'test') {
        reviews++
        return reviews === 1
          ? '{"approved": false, "rejections": [{"memberId": "w2", "feedback": "fix bug"}]}'
          : '{"approved": true}'
      }
      if (node.id === 'w2') return prompt.includes('fix bug') ? 'fixed' : 'buggy'
      if (node.id === 'sum') return prompt.includes('fixed') && !prompt.includes('buggy') ? 'GOOD' : 'BAD'
      return 'ok'
    }
    const { d, events } = deps(call)
    const out = await runTeam(pipeline(), history, d)
    expect(calls.filter((c) => c === 'w2')).toHaveLength(2)
    expect(calls.filter((c) => c === 'w1')).toHaveLength(1)
    expect(events).toContain('w2:rejected')
    expect(out.content).toBe('GOOD')
  })

  it('skips boxes the delegator did not assign', async () => {
    const call: CallFn = async (node) => {
      if (node.id === 'arch') return '{"plan":"p","subtasks":[{"memberId":"w1","task":"A"}]}'
      if (node.id === 'test') return '{"approved": true}'
      if (node.id === 'sum') return 'END'
      return 'work'
    }
    const { d } = deps(call)
    const out = await runTeam(pipeline(), history, d)
    expect(out.log.nodes.w2.status).toBe('skipped')
    expect(out.log.nodes.sum.status).toBe('done')
  })

  it('lets the lead combine several end results', async () => {
    y = 0
    const t = team([n('arch', 'architect'), n('a', 'worker'), n('b', 'researcher')], [e('arch', 'a'), e('arch', 'b')])
    const calls: string[] = []
    const call: CallFn = async (node, _s, prompt) => {
      calls.push(node.id)
      if (node.id === 'arch' && isDelegation(prompt)) return 'no json here'
      if (node.id === 'arch') return 'COMBINED'
      return node.id
    }
    const { d } = deps(call)
    const out = await runTeam(t, history, d)
    expect(out.content).toBe('COMBINED')
    expect(calls).toEqual(['arch', 'a', 'b', 'arch'])
  })

  it('wait box bundles all inputs', async () => {
    y = 0
    const t = team(
      [n('r1', 'researcher'), n('r2', 'researcher'), n('w', 'wait', { delaySec: 2 }), n('sum', 'summarizer')],
      [e('r1', 'w'), e('r2', 'w'), e('w', 'sum')]
    )
    let sumPrompt = ''
    let slept = 0
    const call: CallFn = async (node, _s, prompt) => {
      if (node.id === 'sum') sumPrompt = prompt
      return `from ${node.id}`
    }
    const { d } = deps(call, { sleep: async (ms) => void (slept = ms) })
    await runTeam(t, history, d)
    expect(slept).toBe(2000)
    expect(sumPrompt).toContain('from r1')
    expect(sumPrompt).toContain('from r2')
  })

  it('approval box waits for the user and can stop the run', async () => {
    y = 0
    const t = team([n('a', 'worker'), n('ok', 'approval'), n('b', 'worker')], [e('a', 'ok'), e('ok', 'b')])
    const call: CallFn = async (node, _s, prompt) => (node.id === 'b' ? `B got: ${prompt.includes('mach es kürzer')}` : 'draft')

    const asked: string[] = []
    const yes = deps(call, {
      requestApproval: async (id, _l, content) => {
        asked.push(`${id}:${content}`)
        return { approved: true, comment: 'mach es kürzer' }
      }
    })
    const out = await runTeam(t, history, yes.d)
    expect(asked).toEqual(['ok:draft'])
    expect(out.content).toBe('B got: true')

    const no = deps(call, { requestApproval: async () => ({ approved: false }) })
    await expect(runTeam(t, history, no.d)).rejects.toBeInstanceOf(StoppedByUser)
  })

  it('loop box repeats until its condition is met', async () => {
    y = 0
    const t = team([n('w', 'worker'), n('l', 'loop', { maxRounds: 4, criterion: 'Muss "v3" enthalten' })], [e('w', 'l')])
    let version = 0
    const call: CallFn = async (node) => {
      if (node.id === 'w') return `v${++version}`
      return version >= 3 ? '{"met": true}' : '{"met": false, "feedback": [{"memberId": "w", "feedback": "weiter"}]}'
    }
    const { d } = deps(call)
    const out = await runTeam(t, history, d)
    expect(out.content).toBe('v3')
  })

  it('switch box routes to the chosen box only', async () => {
    y = 0
    const t = team(
      [n('a', 'worker'), n('s', 'switch'), n('x', 'worker'), n('z', 'worker')],
      [e('a', 's'), e('s', 'x'), e('s', 'z')]
    )
    const call: CallFn = async (node) => {
      if (node.id === 's') return '{"targets": ["z"], "reason": "passt besser"}'
      return `by ${node.id}`
    }
    const { d } = deps(call)
    const out = await runTeam(t, history, d)
    expect(out.log.nodes.x.status).toBe('skipped')
    expect(out.content).toBe('by z')
  })
})

describe('planTeam', () => {
  it('only calls the lead', async () => {
    const calls: string[] = []
    const call: CallFn = async (node, _s, prompt) => {
      calls.push(node.id)
      expect(prompt).toContain('PLAN MODE')
      expect(prompt).toContain('passes its result to')
      return 'the plan'
    }
    const { d } = deps(call)
    const out = await planTeam(pipeline(), history, d)
    expect(calls).toEqual(['arch'])
    expect(out.content).toBe('the plan')
  })
})
