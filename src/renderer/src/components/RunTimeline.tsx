import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { isFlow, kindInfo } from '@shared/flows'
import { predecessors, topoOrder } from '@shared/tree'
import type { NodeStatus, RunLog, Team, TeamNode } from '@shared/types'
import { useApp } from '../store/app'
import { Icon } from './ui'

const STATUS_STYLE: Record<NodeStatus, string> = {
  idle: 'text-muted bg-subtle',
  waiting: 'text-muted bg-subtle',
  working: 'text-accent bg-accent-soft',
  awaiting: 'text-[#b8860b] bg-[#b8860b]/12',
  done: 'text-ok bg-ok/12',
  rejected: 'text-[#b8860b] bg-[#b8860b]/12',
  skipped: 'text-muted/70 bg-transparent line-through',
  error: 'text-err bg-err/12'
}

function Row({ team, node, log }: { team: Team; node: TeamNode; log: RunLog }): JSX.Element {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const lang = i18n.language as 'de' | 'en'
  const state = log.nodes[node.id]
  const status: NodeStatus = state?.status ?? 'idle'
  const info = kindInfo(node.role)
  const from = predecessors(team, node.id).map((p) => p.label?.trim() || kindInfo(p.role).name[lang])
  const hasDetails = !!(state?.task || state?.output)
  return (
    <div>
      <button
        disabled={!hasDetails}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-subtle disabled:hover:bg-transparent"
      >
        <span style={{ color: info.color }} className="w-4 shrink-0 text-center">
          {info.icon}
        </span>
        <span className={`shrink-0 font-medium ${isFlow(node.role) ? 'italic' : ''}`}>
          {node.label?.trim() || info.name[lang]}
        </span>
        {from.length > 0 && <span className="truncate text-xs text-muted">← {from.join(', ')}</span>}
        {from.length === 0 && node.model && <span className="truncate text-xs text-muted">{node.model.model}</span>}
        <span className={`ml-auto flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-xs ${STATUS_STYLE[status]}`}>
          {(status === 'working' || status === 'awaiting') && (
            <span className={`pulse h-1.5 w-1.5 rounded-full ${status === 'working' ? 'bg-accent' : 'bg-[#b8860b]'}`} />
          )}
          {t(`status.${status}`)}
        </span>
        {hasDetails && <Icon.Chevron size={14} className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />}
      </button>
      {open && (
        <div className="mb-2 ml-8 mr-2 space-y-2 rounded-lg border border-line bg-bg p-3 text-xs">
          {state?.task && (
            <div>
              <div className="mb-0.5 font-medium text-muted">Input</div>
              <div className="max-h-40 overflow-y-auto whitespace-pre-wrap">{state.task}</div>
            </div>
          )}
          {state?.output && (
            <div>
              <div className="mb-0.5 font-medium text-muted">Output</div>
              <div className="max-h-60 overflow-y-auto whitespace-pre-wrap">{state.output}</div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default function RunTimeline({
  log,
  live,
  defaultOpen
}: {
  log: RunLog
  live?: boolean
  defaultOpen?: boolean
}): JSX.Element | null {
  const { t } = useTranslation()
  const team = useApp((s) => s.teams.find((x) => x.id === log.teamId))
  const [open, setOpen] = useState(defaultOpen ?? false)
  if (!team) return null
  const order = topoOrder(team) ?? team.nodes
  const states = Object.values(log.nodes)
  const done = states.filter((n) => n.status === 'done').length
  const used = states.filter((n) => n.status !== 'idle' && n.status !== 'skipped').length
  return (
    <div className="mb-3 rounded-xl border border-line bg-surface">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 px-3.5 py-2.5 text-sm">
        <Icon.Team size={16} className="text-accent" />
        <span className="font-medium">{live ? t('chat.teamWorking') : t('chat.teamSteps')}</span>
        <span className="text-muted">· {team.name}</span>
        {!live && used > 0 && (
          <span className="text-xs text-muted">
            ({done}/{used})
          </span>
        )}
        <Icon.Chevron size={16} className={`ml-auto text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="border-t border-line px-1.5 py-1.5">
          {order.map((n) => (
            <Row key={n.id} team={team} node={n} log={log} />
          ))}
        </div>
      )}
    </div>
  )
}
