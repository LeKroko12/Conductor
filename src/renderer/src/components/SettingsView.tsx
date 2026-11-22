import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Accent } from '@shared/types'
import { useApp } from '../store/app'
import { POLICIES, PROVIDER_POLICY_LINKS, type PolicyDoc } from '../policies'
import { Button, Card, Icon, PageHeader, Toggle } from './ui'

const ACCENTS: { id: Accent; color: string }[] = [
  { id: 'orange', color: '#e8742a' },
  { id: 'coral', color: '#d97757' },
  { id: 'blue', color: '#3a78d4' },
  { id: 'green', color: '#3b8a5f' },
  { id: 'violet', color: '#8360c8' }
]

function Row({ title, hint, children }: { title: string; hint?: string; children: ReactNode }): JSX.Element {
  return (
    <div className="flex items-center justify-between gap-6 px-6 py-4">
      <div className="min-w-0">
        <div className="text-sm font-medium">{title}</div>
        {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

function Segmented<T extends string>({
  value,
  options,
  onChange
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}): JSX.Element {
  return (
    <div className="flex rounded-lg border border-line bg-bg p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-md px-3 py-1 text-sm ${
            value === o.value ? 'bg-surface font-medium shadow-sm' : 'text-muted hover:text-ink'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function General(): JSX.Element {
  const { t } = useTranslation()
  const { settings, saveSettings } = useApp()
  if (!settings) return <div />

  const pickFolder = async (): Promise<void> => {
    const dir = await window.api.pickFolder()
    if (dir) void saveSettings({ ...settings, workDir: dir })
  }

  return (
    <Card className="divide-y divide-line">
      <Row title={t('settings.language')}>
        <Segmented
          value={settings.language}
          options={[
            { value: 'de', label: 'Deutsch' },
            { value: 'en', label: 'English' }
          ]}
          onChange={(language) => void saveSettings({ ...settings, language })}
        />
      </Row>
      <Row title={t('settings.theme')}>
        <Segmented
          value={settings.theme}
          options={[
            { value: 'light', label: t('settings.light') },
            { value: 'dark', label: t('settings.dark') }
          ]}
          onChange={(theme) => void saveSettings({ ...settings, theme })}
        />
      </Row>
      <Row title={t('settings.accent')} hint={t(`settings.accents.${settings.accent}`)}>
        <div className="flex gap-2">
          {ACCENTS.map((a) => (
            <button
              key={a.id}
              onClick={() => void saveSettings({ ...settings, accent: a.id })}
              title={t(`settings.accents.${a.id}`)}
              aria-label={t(`settings.accents.${a.id}`)}
              className={`flex h-7 w-7 items-center justify-center rounded-full text-white transition-transform hover:scale-110 ${
                settings.accent === a.id ? 'ring-2 ring-ink/30 ring-offset-2 ring-offset-surface' : ''
              }`}
              style={{ background: a.color }}
            >
              {settings.accent === a.id && <Icon.Check size={14} />}
            </button>
          ))}
        </div>
      </Row>
      <Row title={t('settings.workDir')} hint={t('settings.workDirHint')}>
        <div className="flex items-center gap-2">
          <span className="max-w-64 truncate font-mono text-xs text-muted" title={settings.workDir}>
            {settings.workDir}
          </span>
          <Button className="px-2.5 py-1.5" onClick={() => void window.api.openPath(settings.workDir)} title={t('settings.open')}>
            <Icon.Folder size={15} />
          </Button>
          <Button className="px-2.5 py-1.5" onClick={() => void pickFolder()}>
            {t('settings.change')}
          </Button>
        </div>
      </Row>
      <Row title={t('settings.allowEdits')} hint={t('settings.allowEditsHint')}>
        <Toggle
          checked={settings.allowEdits}
          label={t('settings.allowEdits')}
          onChange={(allowEdits) => void saveSettings({ ...settings, allowEdits })}
        />
      </Row>
    </Card>
  )
}

function PolicyCard({ doc }: { doc: PolicyDoc }): JSX.Element {
  return (
    <Card className="px-7 py-6">
      <h2 className="font-serif text-2xl">{doc.title}</h2>
      <p className="mt-2 text-sm text-muted">{doc.intro}</p>
      <div className="mt-5 space-y-5">
        {doc.sections.map((s) => (
          <section key={s.title}>
            <h3 className="mb-1.5 text-sm font-semibold">{s.title}</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-ink/85">
              {s.body.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Card>
  )
}

function Policies(): JSX.Element {
  const { i18n } = useTranslation()
  const p = POLICIES[(i18n.language as 'de' | 'en') ?? 'de'] ?? POLICIES.de
  return (
    <div className="space-y-4">
      <PolicyCard doc={p.usage} />
      <PolicyCard doc={p.privacy} />
      <Card className="px-7 py-5">
        <h3 className="mb-3 text-sm font-semibold">{p.providers}</h3>
        <div className="space-y-2 text-sm">
          {PROVIDER_POLICY_LINKS.map((l) => (
            <div key={l.name} className="flex items-center gap-3">
              <span className="min-w-0 flex-1">{l.name}</span>
              <a href={l.terms} target="_blank" rel="noreferrer" className="text-accent underline">
                {p.terms}
              </a>
              <a href={l.privacy} target="_blank" rel="noreferrer" className="text-accent underline">
                {p.privacyLink}
              </a>
            </div>
          ))}
        </div>
      </Card>
      <p className="px-1 text-xs text-muted">{p.note}</p>
    </div>
  )
}

export default function SettingsView(): JSX.Element {
  const { t } = useTranslation()
  const [tab, setTab] = useState<'general' | 'policies'>('general')
  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-3xl px-8 py-12">
        <PageHeader title={t('settings.title')} />
        <div className="mb-5 flex gap-1 border-b border-line">
          {(['general', 'policies'] as const).map((id) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`-mb-px border-b-2 px-3 py-2 text-sm transition-colors ${
                tab === id ? 'border-accent font-medium text-ink' : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              {t(`settings.${id}`)}
            </button>
          ))}
        </div>
        {tab === 'general' ? <General /> : <Policies />}
      </div>
    </div>
  )
}
