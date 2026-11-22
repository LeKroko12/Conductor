import { createContext, useCallback, useContext, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
  type NodeProps
} from '@xyflow/react'
import dagre from '@dagrejs/dagre'
import { nanoid } from 'nanoid'
import { ROLES } from '@shared/roles'
import { FLOWS, isFlow, kindInfo, needsModel } from '@shared/flows'
import { canConnect, findEnds, findLead, validateTeam } from '@shared/tree'
import { EFFORTS, modelKey, parseModelKey, PROVIDER_LABEL } from '@shared/models'
import type { Effort, ModelInfo, NodeKind, Team, TeamEdge, TeamNode } from '@shared/types'
import { useApp } from '../store/app'
import { Button, Icon } from './ui'

type BoxData = { tn: TeamNode }
type BoxNode = Node<BoxData, 'box'>

const NODE_W = 230
const NODE_H = 92

interface Ctx {
  leadId: string | null
  endIds: Set<string>
  models: ModelInfo[]
}
const EditorCtx = createContext<Ctx>({ leadId: null, endIds: new Set(), models: [] })

const EDGE_DEFAULTS = { type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 } }

function toFlow(team: Team): { nodes: BoxNode[]; edges: Edge[] } {
  return {
    nodes: team.nodes.map((tn) => ({ id: tn.id, type: 'box', position: tn.position, data: { tn } })),
    edges: team.edges.map((e) => ({ id: e.id, source: e.source, target: e.target, ...EDGE_DEFAULTS }))
  }
}

function fromFlow(nodes: BoxNode[], edges: Edge[]): { nodes: TeamNode[]; edges: TeamEdge[] } {
  return {
    nodes: nodes.map((n) => ({ ...n.data.tn, position: n.position })),
    edges: edges.map((e) => ({ id: e.id, source: e.source, target: e.target }))
  }
}

function autoLayout(nodes: BoxNode[], edges: Edge[]): BoxNode[] {
  const g = new dagre.graphlib.Graph()
  g.setGraph({ rankdir: 'TB', nodesep: 40, ranksep: 80 })
  g.setDefaultEdgeLabel(() => ({}))
  nodes.forEach((n) => g.setNode(n.id, { width: NODE_W, height: NODE_H }))
  edges.forEach((e) => g.setEdge(e.source, e.target))
  dagre.layout(g)
  return nodes.map((n) => {
    const p = g.node(n.id)
    return { ...n, position: { x: p.x - NODE_W / 2, y: p.y - NODE_H / 2 } }
  })
}

function KindIcon({ kind, size = 24 }: { kind: NodeKind; size?: number }): JSX.Element {
  const k = kindInfo(kind)
  return (
    <span
      className={`flex shrink-0 items-center justify-center text-sm text-white ${isFlow(kind) ? 'rounded-full' : 'rounded-md'}`}
      style={{ background: k.color, width: size, height: size }}
    >
      {k.icon}
    </span>
  )
}

/* ---------- Box auf der Leinwand ---------- */
function BoxCard({ id, data, selected }: NodeProps<BoxNode>): JSX.Element {
  const { t, i18n } = useTranslation()
  const lang = i18n.language as 'de' | 'en'
  const { leadId, endIds, models } = useContext(EditorCtx)
  const tn = data.tn
  const info = kindInfo(tn.role)
  const flow = isFlow(tn.role)
  const model = tn.model ? models.find((m) => m.provider === tn.model!.provider && m.id === tn.model!.model) : null
  const effortShown = !flow && (model ? model.effortLevels.length > 0 : true)

  let detail: ReactNode
  if (flow && !needsModel(tn.role)) {
    detail =
      tn.role === 'wait' ? (
        <div className="text-muted">
          {(tn.config?.delaySec ?? 0) > 0 ? `${t('editor.delaySec')}: ${tn.config?.delaySec}` : info.description[lang]}
        </div>
      ) : (
        <div className="line-clamp-2 text-muted">{info.description[lang]}</div>
      )
  } else {
    detail = (
      <>
        {tn.model ? (
          <div className="truncate">{model?.name ?? tn.model.model}</div>
        ) : (
          <div className="text-err">{t('editor.noModel')}</div>
        )}
        <div className="mt-0.5 flex items-center gap-1 text-muted">
          <span className="truncate">{tn.model ? PROVIDER_LABEL[tn.model.provider][lang] : ''}</span>
          {effortShown && tn.model && <span className="ml-auto shrink-0">· {t(`effort.${tn.effort}`)}</span>}
          {tn.role === 'loop' && <span className="ml-auto shrink-0">· max {tn.config?.maxRounds ?? 3}×</span>}
        </div>
      </>
    )
  }

  return (
    <div
      style={{ width: NODE_W }}
      className={`rounded-xl border bg-surface transition-shadow ${flow ? 'border-dashed' : ''} ${
        selected ? 'border-accent shadow-[0_0_0_3px_var(--c-accent-soft)]' : flow ? 'border-muted/50' : 'border-line'
      }`}
    >
      <Handle type="target" position={Position.Top} />
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <KindIcon kind={tn.role} />
        <span className="truncate font-medium">{tn.label?.trim() || info.name[lang]}</span>
        <span className="ml-auto flex shrink-0 gap-1">
          {leadId === id && (
            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
              {t('editor.lead')}
            </span>
          )}
          {endIds.has(id) && leadId !== id && (
            <span className="rounded-full bg-subtle px-2 py-0.5 text-[11px] font-medium text-muted">{t('editor.end')}</span>
          )}
        </span>
      </div>
      <div className="px-3 py-2 text-xs">{detail}</div>
      <Handle type="source" position={Position.Bottom} />
    </div>
  )
}

const nodeTypes = { box: BoxCard }

/* ---------- Rechtes Panel ---------- */
function KindList({ kinds, value, onPick }: { kinds: NodeKind[]; value: NodeKind; onPick: (k: NodeKind) => void }): JSX.Element {
  const { i18n } = useTranslation()
  const lang = i18n.language as 'de' | 'en'
  return (
    <div className="grid grid-cols-1 gap-1">
      {kinds.map((k) => {
        const info = kindInfo(k)
        return (
          <button
            key={k}
            onClick={() => onPick(k)}
            className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-sm ${
              value === k ? 'border-accent/50 bg-accent-soft' : 'border-transparent hover:bg-subtle'
            }`}
          >
            <span style={{ color: info.color }} className="w-4 text-center">
              {info.icon}
            </span>
            {info.name[lang]}
          </button>
        )
      })}
    </div>
  )
}

function Inspector({
  node,
  onChange,
  onDelete
}: {
  node: TeamNode | null
  onChange: (patch: Partial<TeamNode>) => void
  onDelete: () => void
}): JSX.Element {
  const { t, i18n } = useTranslation()
  const lang = i18n.language as 'de' | 'en'
  const { models } = useContext(EditorCtx)
  const setView = useApp((s) => s.setView)

  if (!node) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-6 text-center text-sm text-muted">
        <Icon.Team size={28} className="mb-3 opacity-60" />
        {t('editor.inspectorEmpty')}
        <p className="mt-4 text-xs">{t('editor.howto')}</p>
      </div>
    )
  }
  const info = kindInfo(node.role)
  const flow = isFlow(node.role)
  const current = node.model ? modelKey(node.model.provider, node.model.model) : ''
  const modelInfo = node.model ? models.find((m) => modelKey(m.provider, m.id) === current) : undefined
  const effortLevels: Effort[] = modelInfo ? modelInfo.effortLevels : EFFORTS
  const groups = new Map<string, ModelInfo[]>()
  models.forEach((m) => groups.set(m.provider, [...(groups.get(m.provider) ?? []), m]))
  const config = node.config ?? {}

  const label = 'mb-1.5 block text-xs font-medium text-muted'
  const input = 'w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-accent/60'

  const modelPicker = models.length === 0 ? (
    <div className="text-sm text-muted">
      {t('chat.noAccounts')}{' '}
      <button className="text-accent underline" onClick={() => setView({ name: 'accounts' })}>
        {t('chat.connectNow')}
      </button>
    </div>
  ) : (
    <select
      className={input}
      value={current}
      onChange={(e) => {
        if (!e.target.value) return onChange({ model: null })
        const ref = parseModelKey(e.target.value)
        const m = models.find((x) => x.provider === ref.provider && x.id === ref.model)
        const effort =
          m && m.effortLevels.length && !m.effortLevels.includes(node.effort)
            ? m.effortLevels[m.effortLevels.length - 1]
            : node.effort
        onChange({ model: ref, effort })
      }}
    >
      <option value="">{t('editor.pickModel')}</option>
      {node.model && !modelInfo && <option value={current}>{node.model.model}</option>}
      {[...groups.entries()].map(([provider, list]) => (
        <optgroup key={provider} label={PROVIDER_LABEL[list[0].provider][lang]}>
          {list.map((m) => (
            <option key={m.id} value={modelKey(m.provider, m.id)}>
              {m.name}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  )

  return (
    <div className="space-y-5 p-5">
      <div className="font-serif text-lg">{t('editor.inspector')}</div>

      <div>
        <label className={label}>{flow ? t('editor.flows') : t('editor.role')}</label>
        <KindList
          kinds={flow ? FLOWS.map((f) => f.id) : ROLES.map((r) => r.id)}
          value={node.role}
          onPick={(role) => onChange({ role })}
        />
        <p className="mt-2 rounded-lg bg-subtle px-3 py-2 text-xs leading-relaxed text-ink/80">{info.description[lang]}</p>
      </div>

      <div>
        <label className={label}>{t('editor.label')}</label>
        <input
          className={input}
          value={node.label ?? ''}
          placeholder={info.name[lang]}
          onChange={(e) => onChange({ label: e.target.value })}
        />
      </div>

      {node.role === 'wait' && (
        <div>
          <label className={label}>{t('editor.delaySec')}</label>
          <input
            type="number"
            min={0}
            max={3600}
            className={input}
            value={config.delaySec ?? 0}
            onChange={(e) => onChange({ config: { ...config, delaySec: Math.max(0, Number(e.target.value) || 0) } })}
          />
        </div>
      )}

      {node.role === 'loop' && (
        <>
          <div>
            <label className={label}>{t('editor.criterion')}</label>
            <textarea
              className={`${input} min-h-20 resize-y`}
              value={config.criterion ?? ''}
              placeholder={t('editor.criterionPlaceholder')}
              onChange={(e) => onChange({ config: { ...config, criterion: e.target.value } })}
            />
          </div>
          <div>
            <label className={label}>{t('editor.maxRounds')}</label>
            <input
              type="number"
              min={1}
              max={10}
              className={input}
              value={config.maxRounds ?? 3}
              onChange={(e) =>
                onChange({ config: { ...config, maxRounds: Math.min(10, Math.max(1, Number(e.target.value) || 1)) } })
              }
            />
          </div>
        </>
      )}

      {needsModel(node.role) ? (
        <div>
          <label className={label}>{flow ? t('editor.judgeModel') : t('editor.model')}</label>
          {modelPicker}
        </div>
      ) : (
        <p className="text-xs text-muted">{t('editor.noModelNeeded')}</p>
      )}

      {!flow && (
        <div>
          <label className={label}>{t('editor.effort')}</label>
          {effortLevels.length === 0 ? (
            <p className="text-xs text-muted">{t('editor.effortNA')}</p>
          ) : (
            <div className="flex rounded-lg border border-line bg-bg p-0.5">
              {EFFORTS.map((e) => {
                const ok = effortLevels.includes(e)
                return (
                  <button
                    key={e}
                    disabled={!ok}
                    onClick={() => onChange({ effort: e })}
                    className={`flex-1 rounded-md px-2 py-1.5 text-xs transition-colors disabled:opacity-35 ${
                      node.effort === e ? 'bg-surface font-medium shadow-sm' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {t(`effort.${e}`)}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}

      {!flow && (
        <div>
          <label className={label}>{t('editor.extra')}</label>
          <textarea
            className={`${input} min-h-20 resize-y`}
            value={node.extraPrompt ?? ''}
            placeholder={t('editor.extraPlaceholder')}
            onChange={(e) => onChange({ extraPrompt: e.target.value })}
          />
        </div>
      )}

      <Button variant="danger" className="w-full" onClick={onDelete}>
        <Icon.Trash size={15} />
        {t('editor.deleteBox')}
      </Button>
    </div>
  )
}

/* ---------- Palette mit zwei Spalten ---------- */
function PaletteItem({ kind, onAdd }: { kind: NodeKind; onAdd: (k: NodeKind) => void }): JSX.Element {
  const { i18n } = useTranslation()
  const lang = i18n.language as 'de' | 'en'
  const info = kindInfo(kind)
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('application/x-kind', kind)
        e.dataTransfer.effectAllowed = 'move'
      }}
      onClick={() => onAdd(kind)}
      title={info.description[lang]}
      className={`flex cursor-grab items-center gap-2 rounded-lg border bg-surface px-2 py-2 text-sm hover:border-muted/40 active:cursor-grabbing ${
        isFlow(kind) ? 'border-dashed border-muted/50' : 'border-line'
      }`}
    >
      <KindIcon kind={kind} size={22} />
      <span className="truncate font-medium">{info.name[lang]}</span>
    </div>
  )
}

/* ---------- Editor ---------- */
function EditorInner({ team }: { team: Team }): JSX.Element {
  const { t } = useTranslation()
  const { models, saveTeam, setView } = useApp()
  const initial = useMemo(() => toFlow(team), [team])
  const [nodes, setNodes, onNodesChange] = useNodesState<BoxNode>(initial.nodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initial.edges)
  const [name, setName] = useState(team.name)
  const [dirty, setDirty] = useState(false)
  const [savedFlash, setSavedFlash] = useState(false)
  const wrapper = useRef<HTMLDivElement>(null)
  const rf = useReactFlow<BoxNode, Edge>()

  const selected = nodes.find((n) => n.selected) ?? null
  const graph = fromFlow(nodes, edges)
  const leadId = findLead(graph)?.id ?? null
  const endIds = new Set(nodes.length > 1 ? findEnds(graph).map((n) => n.id) : [])
  const errors = validateTeam(graph)

  const markDirty = (): void => setDirty(true)

  const addBox = useCallback(
    (kind: NodeKind, position?: { x: number; y: number }) => {
      const pos =
        position ??
        (() => {
          const rect = wrapper.current?.getBoundingClientRect()
          const center = rect
            ? rf.screenToFlowPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 3 })
            : { x: 0, y: 0 }
          return { x: center.x - NODE_W / 2 + (Math.random() * 40 - 20), y: center.y + (Math.random() * 40 - 20) }
        })()
      const firstModel = needsModel(kind) ? models[0] : undefined
      const tn: TeamNode = {
        id: nanoid(8),
        role: kind,
        model: firstModel ? { provider: firstModel.provider, model: firstModel.id } : null,
        effort: firstModel?.effortLevels.includes('medium') ? 'medium' : (firstModel?.effortLevels[0] ?? 'medium'),
        config: kind === 'loop' ? { maxRounds: 3 } : kind === 'wait' ? { delaySec: 0 } : undefined,
        position: pos
      }
      setNodes((ns) => [
        ...ns.map((n) => ({ ...n, selected: false })),
        { id: tn.id, type: 'box', position: pos, data: { tn }, selected: true }
      ])
      markDirty()
    },
    [models, rf, setNodes]
  )

  const onConnect = useCallback(
    (c: Connection) => {
      if (!c.source || !c.target || !canConnect(edges, c.source, c.target)) return
      setEdges((es) => addEdge({ ...c, id: nanoid(8), ...EDGE_DEFAULTS }, es))
      markDirty()
    },
    [edges, setEdges]
  )

  const updateSelected = (patch: Partial<TeamNode>): void => {
    if (!selected) return
    setNodes((ns) =>
      ns.map((n) => {
        if (n.id !== selected.id) return n
        const tn = { ...n.data.tn, ...patch }
        // Ablauf-Box ohne Modellbedarf: Modell entfernen
        if (patch.role && !needsModel(patch.role)) tn.model = null
        if (patch.role && needsModel(patch.role) && !tn.model && models[0]) {
          tn.model = { provider: models[0].provider, model: models[0].id }
        }
        return { ...n, data: { tn } }
      })
    )
    markDirty()
  }

  const deleteSelected = (): void => {
    if (!selected) return
    setNodes((ns) => ns.filter((n) => n.id !== selected.id))
    setEdges((es) => es.filter((e) => e.source !== selected.id && e.target !== selected.id))
    markDirty()
  }

  const arrange = (): void => {
    setNodes((ns) => autoLayout(ns, edges))
    setTimeout(() => void rf.fitView({ padding: 0.25, duration: 300 }), 30)
    markDirty()
  }

  const save = async (): Promise<void> => {
    await saveTeam({ ...team, name: name.trim() || t('common.untitled'), ...fromFlow(nodes, edges), updatedAt: Date.now() })
    setDirty(false)
    setSavedFlash(true)
    setTimeout(() => setSavedFlash(false), 1500)
  }

  const onDrop = (e: DragEvent): void => {
    e.preventDefault()
    const kind = e.dataTransfer.getData('application/x-kind') as NodeKind
    if (!kind) return
    const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY })
    addBox(kind, { x: p.x - NODE_W / 2, y: p.y - 20 })
  }

  return (
    <EditorCtx.Provider value={{ leadId, endIds, models }}>
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Kopfzeile */}
        <div className="flex items-center gap-3 border-b border-line bg-bg px-4 py-2.5">
          <Button variant="ghost" className="px-2" onClick={() => setView({ name: 'teams' })} title={t('common.back')}>
            <Icon.Back size={18} />
          </Button>
          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              markDirty()
            }}
            aria-label={t('editor.name')}
            className="min-w-0 flex-1 rounded-lg bg-transparent px-2 py-1 font-serif text-xl outline-none hover:bg-subtle focus:bg-subtle"
          />
          {dirty && <span className="text-xs text-muted">{t('editor.unsaved')}</span>}
          <Button onClick={arrange}>
            <Icon.Layout size={16} />
            {t('editor.layout')}
          </Button>
          <Button variant="primary" onClick={() => void save()}>
            {savedFlash ? <Icon.Check size={16} /> : null}
            {savedFlash ? t('common.saved') : t('common.save')}
          </Button>
        </div>

        <div className="flex min-h-0 flex-1">
          {/* Palette: Rollen | Ablauf */}
          <div className="w-[300px] shrink-0 overflow-y-auto border-r border-line bg-sidebar p-3">
            <div className="mb-3 px-1 text-[11px] text-muted/80">{t('editor.paletteHint')}</div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <div className="px-1 pb-0.5 text-xs font-medium text-muted">{t('editor.palette')}</div>
                {ROLES.map((r) => (
                  <PaletteItem key={r.id} kind={r.id} onAdd={addBox} />
                ))}
              </div>
              <div className="space-y-1.5">
                <div className="px-1 pb-0.5 text-xs font-medium text-muted">{t('editor.flows')}</div>
                {FLOWS.map((f) => (
                  <PaletteItem key={f.id} kind={f.id} onAdd={addBox} />
                ))}
              </div>
            </div>
          </div>

          {/* Leinwand */}
          <div ref={wrapper} className="relative min-w-0 flex-1" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
            <ReactFlow<BoxNode, Edge>
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onNodesChange={(c) => {
                onNodesChange(c)
                if (c.toArray().some((x) => x.type === 'position' || x.type === 'remove')) markDirty()
              }}
              onEdgesChange={(c) => {
                onEdgesChange(c)
                if (c.toArray().some((x) => x.type === 'remove')) markDirty()
              }}
              onConnect={onConnect}
              isValidConnection={(c) => !!c.source && !!c.target && canConnect(edges, c.source, c.target)}
              deleteKeyCode={['Delete', 'Backspace']}
              defaultEdgeOptions={EDGE_DEFAULTS}
              fitView
              fitViewOptions={{ padding: 0.3, maxZoom: 1 }}
              proOptions={{ hideAttribution: true }}
            >
              <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color="var(--c-border)" />
              <Controls showInteractive={false} position="bottom-left" />
            </ReactFlow>
            {errors.length > 0 && nodes.length > 0 && (
              <div className="pointer-events-none absolute bottom-4 left-1/2 max-w-md -translate-x-1/2 space-y-0.5 rounded-xl border border-line bg-surface/95 px-4 py-2.5 text-xs text-ink shadow-sm">
                {errors.map((e) => (
                  <div key={e} className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#b8860b]" />
                    {t(`editor.errors.${e}`)}
                  </div>
                ))}
              </div>
            )}
            {nodes.length === 0 && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted">
                ← {t('editor.paletteHint')}
              </div>
            )}
          </div>

          {/* Inspector */}
          <div className="w-80 shrink-0 overflow-y-auto border-l border-line bg-bg">
            <Inspector node={selected?.data.tn ?? null} onChange={updateSelected} onDelete={deleteSelected} />
          </div>
        </div>
      </div>
    </EditorCtx.Provider>
  )
}

export default function TeamEditor({ teamId }: { teamId: string }): JSX.Element {
  const team = useApp((s) => s.teams.find((t) => t.id === teamId))
  // Nur beim Öffnen übernehmen – danach arbeitet der Editor lokal bis zum Speichern.
  const [snapshot] = useState(team)
  if (!snapshot) return <div className="p-8 text-muted">Team not found</div>
  return (
    <ReactFlowProvider>
      <EditorInner team={snapshot} />
    </ReactFlowProvider>
  )
}
