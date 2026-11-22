import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { modelKey, PROVIDER_LABEL } from '@shared/models'
import type { ProviderId } from '@shared/types'
import { useApp } from '../store/app'
import { Icon } from './ui'

/** Dropdown: Team oder einzelnes Modell als Chat-Ziel. */
export default function TargetPicker({ value, onChange }: { value: string | null; onChange: (v: string) => void }): JSX.Element {
  const { t, i18n } = useTranslation()
  const lang = i18n.language as 'de' | 'en'
  const { teams, models, setView } = useApp()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const h = (e: MouseEvent): void => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  let label = t('chat.pickTarget')
  if (value?.startsWith('team:')) {
    const team = teams.find((x) => `team:${x.id}` === value)
    if (team) label = team.name
  } else if (value?.startsWith('model:')) {
    const m = models.find((x) => `model:${modelKey(x.provider, x.id)}` === value)
    label = m ? `${m.name} · ${PROVIDER_LABEL[m.provider][lang]}` : value.split(':').slice(2).join(':')
  }

  const byProvider = new Map<ProviderId, typeof models>()
  models.forEach((m) => byProvider.set(m.provider, [...(byProvider.get(m.provider) ?? []), m]))

  const pick = (v: string): void => {
    onChange(v)
    setOpen(false)
  }

  const item = (v: string, text: string, sub?: string): JSX.Element => (
    <button
      key={v}
      onClick={() => pick(v)}
      className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-subtle ${value === v ? 'font-medium' : ''}`}
    >
      <span className="truncate">{text}</span>
      {sub && <span className="truncate text-xs text-muted">{sub}</span>}
      {value === v && <Icon.Check size={14} className="ml-auto shrink-0 text-accent" />}
    </button>
  )

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        className="flex max-w-72 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-ink/80 hover:bg-subtle"
      >
        {value?.startsWith('team:') && <Icon.Team size={15} className="text-accent" />}
        <span className="truncate">{label}</span>
        <Icon.Chevron size={14} className="shrink-0 text-muted" />
      </button>
      {open && (
        <div className="absolute bottom-full left-0 z-30 mb-2 max-h-96 w-80 overflow-y-auto rounded-xl border border-line bg-surface p-1.5 shadow-lg">
          {teams.length > 0 && (
            <>
              <div className="px-2.5 pb-1 pt-1.5 text-xs font-medium text-muted">{t('chat.teams')}</div>
              {teams.map((x) => item(`team:${x.id}`, x.name, t('teams.boxes', { count: x.nodes.length })))}
            </>
          )}
          <div className="px-2.5 pb-1 pt-2.5 text-xs font-medium text-muted">{t('chat.models')}</div>
          {models.length === 0 && (
            <div className="px-2.5 py-2 text-sm text-muted">
              {t('chat.noAccounts')}{' '}
              <button className="text-accent underline" onClick={() => setView({ name: 'accounts' })}>
                {t('chat.connectNow')}
              </button>
            </div>
          )}
          {[...byProvider.entries()].map(([provider, list]) => (
            <div key={provider}>
              <div className="px-2.5 pt-1.5 text-[11px] uppercase tracking-wide text-muted/80">
                {PROVIDER_LABEL[provider][lang]}
              </div>
              {list.map((m) => item(`model:${modelKey(m.provider, m.id)}`, m.name))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
