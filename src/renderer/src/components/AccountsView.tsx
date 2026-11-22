import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { VENDOR_PROVIDERS } from '@shared/models'
import type { ProviderId, Vendor } from '@shared/types'
import { useApp } from '../store/app'
import { Button, Card, Dot, Icon, PageHeader } from './ui'

const CLI_NAME: Record<Vendor, string> = {
  anthropic: 'Claude Code',
  openai: 'Codex CLI',
  google: 'Antigravity CLI'
}

const VENDOR_COLOR: Record<Vendor, string> = {
  anthropic: '#D97757',
  openai: '#10A37F',
  google: '#4285F4'
}

function KeyForm({ id, hasKey }: { id: ProviderId; hasKey: boolean }): JSX.Element {
  const { t } = useTranslation()
  const refresh = useApp((s) => s.refreshProviders)
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const save = async (): Promise<void> => {
    setBusy(true)
    setMsg(null)
    const r = await window.api.providers.setKey(id, key)
    setBusy(false)
    if (r.ok) {
      setKey('')
      setMsg({ ok: true, text: t('accounts.keySaved') })
      void refresh()
    } else {
      setMsg({ ok: false, text: t('accounts.keyInvalid', { error: r.error ?? '' }) })
    }
  }

  const remove = async (): Promise<void> => {
    await window.api.providers.setKey(id, null)
    setMsg(null)
    void refresh()
  }

  return (
    <div>
      <div className="flex gap-2">
        <input
          type="password"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder={hasKey ? '••••••••••••••••' : t('accounts.keyPlaceholder')}
          className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 py-2 font-mono text-sm outline-none focus:border-accent/60"
        />
        <Button onClick={() => void save()} disabled={!key.trim() || busy}>
          {busy ? '…' : t('common.test')}
        </Button>
        {hasKey && (
          <Button variant="ghost" onClick={() => void remove()} title={t('common.remove')}>
            <Icon.Trash size={15} />
          </Button>
        )}
      </div>
      {msg && <p className={`mt-1.5 text-xs ${msg.ok ? 'text-ok' : 'text-err'}`}>{msg.text}</p>}
    </div>
  )
}

function VendorCard({ vendor }: { vendor: Vendor }): JSX.Element {
  const { t } = useTranslation()
  const statuses = useApp((s) => s.statuses)
  const loading = useApp((s) => s.providersLoading)
  const { cli, api, name } = VENDOR_PROVIDERS[vendor]
  const cliStatus = statuses.find((s) => s.id === cli)
  const apiStatus = statuses.find((s) => s.id === api)
  const refresh = useApp((s) => s.refreshProviders)
  const [loginMsg, setLoginMsg] = useState<string | null>(null)
  const [polling, setPolling] = useState(false)
  const [busy, setBusy] = useState(false)
  const pollTimer = useRef<number | null>(null)
  const connected = !!cliStatus?.connected || !!apiStatus?.connected

  const stopPolling = (): void => {
    if (pollTimer.current) window.clearInterval(pollTimer.current)
    pollTimer.current = null
    setPolling(false)
  }
  useEffect(() => stopPolling, [])
  // Sobald die Anmeldung erkannt wird: Warten beenden
  useEffect(() => {
    if (polling && cliStatus?.connected) {
      stopPolling()
      setLoginMsg(null)
    }
  }, [polling, cliStatus?.connected])

  const login = async (): Promise<void> => {
    const r = await window.api.providers.login(cli)
    if (!r.ok) return setLoginMsg(t('accounts.notInstalled', { cli: CLI_NAME[vendor] }))
    setLoginMsg(t('accounts.loginStarted'))
    // Anmeldestatus regelmäßig prüfen (max. 3 Minuten)
    stopPolling()
    setPolling(true)
    const started = Date.now()
    pollTimer.current = window.setInterval(() => {
      if (Date.now() - started > 180_000) return stopPolling()
      void refresh()
    }, 4000)
  }

  const logout = async (): Promise<void> => {
    setBusy(true)
    const r = await window.api.providers.logout(cli)
    setBusy(false)
    if (!r.ok) return setLoginMsg(t('accounts.logoutFailed', { error: r.error ?? '' }))
    if (r.interactive) {
      setLoginMsg(t('accounts.logoutInteractive'))
    } else {
      setLoginMsg(t('accounts.loggedOut'))
    }
    void refresh()
  }

  return (
    <Card className="p-6">
      <div className="mb-5 flex items-center gap-3">
        <span
          className="flex h-10 w-10 items-center justify-center rounded-xl font-serif text-lg text-white"
          style={{ background: VENDOR_COLOR[vendor] }}
        >
          {name[0]}
        </span>
        <div>
          <div className="font-serif text-xl">{name}</div>
          <div className="flex items-center gap-1.5 text-xs text-muted">
            <Dot ok={connected} />
            {connected ? t('accounts.connected') : t('accounts.notConnected')}
          </div>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <div className="rounded-xl border border-line bg-bg p-4">
          <div className="mb-1 flex items-center gap-2 text-sm font-medium">
            <Dot ok={!!cliStatus?.connected} pulse={loading && !cliStatus} />
            {t('accounts.subscription')}
          </div>
          <p className="mb-3 text-xs text-muted">{t('accounts.subscriptionHint', { cli: CLI_NAME[vendor] })}</p>
          {cliStatus && !cliStatus.available ? (
            <p className="text-xs text-err">{t('accounts.notInstalled', { cli: CLI_NAME[vendor] })}</p>
          ) : cliStatus?.connected ? (
            <div className="flex items-center gap-3">
              <p className="min-w-0 flex-1 truncate text-xs text-ok">
                {t('accounts.connected')}
                {cliStatus.detail ? ` · ${cliStatus.detail}` : ''}
              </p>
              <Button onClick={() => void logout()} disabled={busy}>
                {t('accounts.logout')}
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <Button variant="primary" onClick={() => void login()} disabled={!cliStatus}>
                {t('accounts.login')}
              </Button>
              {polling && (
                <span className="flex items-center gap-1.5 text-xs text-muted">
                  <span className="pulse h-1.5 w-1.5 rounded-full bg-accent" />
                  {t('accounts.waitingLogin')}
                </span>
              )}
            </div>
          )}
          {loginMsg && <p className="mt-2 text-xs text-muted">{loginMsg}</p>}
        </div>

        <div className="rounded-xl border border-line bg-bg p-4">
          <div className="mb-1 flex items-center gap-2 text-sm font-medium">
            <Dot ok={!!apiStatus?.connected} />
            {t('accounts.apiKey')}
          </div>
          <p className="mb-3 text-xs text-muted">{t('accounts.apiKeyHint')}</p>
          <KeyForm id={api} hasKey={!!apiStatus?.connected} />
        </div>
      </div>
    </Card>
  )
}

export default function AccountsView(): JSX.Element {
  const { t } = useTranslation()
  const refresh = useApp((s) => s.refreshProviders)
  const loading = useApp((s) => s.providersLoading)
  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-4xl px-8 py-12">
        <PageHeader
          title={t('accounts.title')}
          subtitle={t('accounts.subtitle')}
          actions={
            <Button onClick={() => void refresh()} disabled={loading}>
              <Icon.Refresh size={15} className={loading ? 'animate-spin' : ''} />
              {t('common.refresh')}
            </Button>
          }
        />
        <div className="space-y-4">
          {(['anthropic', 'openai', 'google'] as Vendor[]).map((v) => (
            <VendorCard key={v} vendor={v} />
          ))}
        </div>
      </div>
    </div>
  )
}
