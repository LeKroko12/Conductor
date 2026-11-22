import { describe, expect, it } from 'vitest'
import { canConnect, findLead, topoOrder, validateTeam } from '../src/shared/tree'
import type { NodeKind, TeamEdge, TeamNode } from '../src/shared/types'

const node = (id: string, role: NodeKind = 'worker', withModel = true, y = 0): TeamNode => ({
  id,
  role,
  model: withModel ? { provider: 'claude-cli', model: 'claude-haiku-5-5' } : null,
  effort: 'low',
  position: { x: 0, y }
})
const edge = (s: string, t: string): TeamEdge => ({ id: `${s}-${t}`, source: s, target: t })

describe('validateTeam', () => {
  it('accepts boxes with several inputs and outputs', () => {
    const nodes = [node('a'), node('b'), node('c'), node('d')]
    const edges = [edge('a', 'b'), edge('a', 'c'), edge('b', 'd'), edge('c', 'd')]
    expect(validateTeam({ nodes, edges })).toEqual([])
  })
  it('reports empty teams', () => {
    expect(validateTeam({ nodes: [], edges: [] })).toEqual(['empty'])
  })
  it('reports cycles', () => {
    const errs = validateTeam({ nodes: [node('a'), node('b'), node('c')], edges: [edge('a', 'b'), edge('b', 'c'), edge('c', 'b')] })
    expect(errs).toContain('cycle')
  })
  it('reports missing models only where a model is needed', () => {
    expect(validateTeam({ nodes: [node('a', 'worker', false)], edges: [] })).toContain('missingModel')
    expect(validateTeam({ nodes: [node('a'), node('w', 'wait', false)], edges: [edge('a', 'w')] })).toEqual([])
  })
  it('requires start boxes to be roles', () => {
    expect(validateTeam({ nodes: [node('w', 'wait'), node('a')], edges: [edge('w', 'a')] })).toContain('startNotRole')
  })
})

describe('canConnect', () => {
  const edges = [edge('a', 'b'), edge('b', 'c')]
  it('allows a second input', () => expect(canConnect(edges, 'a', 'c')).toBe(true))
  it('forbids duplicates', () => expect(canConnect(edges, 'a', 'b')).toBe(false))
  it('forbids cycles', () => expect(canConnect(edges, 'c', 'a')).toBe(false))
  it('forbids self loops', () => expect(canConnect(edges, 'a', 'a')).toBe(false))
})

describe('graph helpers', () => {
  it('picks the topmost start box as lead', () => {
    const nodes = [node('low', 'worker', true, 300), node('top', 'architect', true, 0), node('x', 'worker', true, 500)]
    expect(findLead({ nodes, edges: [edge('top', 'x')] })?.id).toBe('top')
  })
  it('orders boxes topologically', () => {
    const nodes = [node('c'), node('a'), node('b')]
    expect(topoOrder({ nodes, edges: [edge('a', 'b'), edge('b', 'c')] })?.map((n) => n.id)).toEqual(['a', 'b', 'c'])
  })
})
