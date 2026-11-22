import { PROVIDERS } from '@shared/models'
import type { ModelInfo, ProviderId, ProviderStatus } from '@shared/types'
import { anthropicApi, googleApi, openaiApi } from './apiProviders'
import { claudeCli } from './claudeCli'
import { codexCli } from './codexCli'
import { geminiCli } from './geminiCli'
import { openConsole, runProcess, which } from './proc'
import type { Provider } from './types'

export const providers: Record<ProviderId, Provider> = {
  'claude-cli': claudeCli,
  'codex-cli': codexCli,
  'gemini-cli': geminiCli,
  'anthropic-api': anthropicApi,
  'openai-api': openaiApi,
  'google-api': googleApi
}

export async function allStatuses(): Promise<ProviderStatus[]> {
  return Promise.all(PROVIDERS.map((id) => providers[id].status()))
}

/** Modelle aller verbundenen Anbieter. */
export async function connectedModels(): Promise<ModelInfo[]> {
  const statuses = await allStatuses()
  const lists = await Promise.all(
    statuses.filter((s) => s.connected).map((s) => providers[s.id].listModels())
  )
  return lists.flat()
}

const LOGIN_COMMANDS: Partial<Record<ProviderId, { exe: string; cmd: string }>> = {
  'claude-cli': { exe: 'claude', cmd: 'claude auth login' },
  'codex-cli': { exe: 'codex', cmd: 'codex login' },
  'gemini-cli': { exe: 'agy', cmd: 'agy' }
}

/** Startet den Login der CLI in einem eigenen Konsolenfenster. */
export async function startCliLogin(id: ProviderId): Promise<{ ok: boolean; reason?: string }> {
  const entry = LOGIN_COMMANDS[id]
  if (!entry) return { ok: false, reason: 'noCli' }
  if (!(await which(entry.exe))) return { ok: false, reason: 'notInstalled' }
  openConsole(entry.cmd)
  return { ok: true }
}

/**
 * Meldet die CLI ab. Claude und Codex können das direkt; Antigravity nur
 * interaktiv über "/logout" – dafür wird ein Fenster geöffnet.
 */
export async function cliLogout(id: ProviderId): Promise<{ ok: boolean; interactive?: boolean; error?: string }> {
  try {
    if (id === 'claude-cli') {
      const exe = await which('claude')
      if (!exe) return { ok: false, error: 'notInstalled' }
      const r = await runProcess({ cmd: exe, args: ['auth', 'logout'] })
      return r.code === 0 ? { ok: true } : { ok: false, error: (r.stderr || r.stdout).trim() }
    }
    if (id === 'codex-cli') {
      if (!(await which('codex'))) return { ok: false, error: 'notInstalled' }
      const r = await runProcess({ cmd: 'codex', args: ['logout'], shell: true })
      return r.code === 0 ? { ok: true } : { ok: false, error: (r.stderr || r.stdout).trim() }
    }
    if (id === 'gemini-cli') {
      if (!(await which('agy'))) return { ok: false, error: 'notInstalled' }
      openConsole('echo Tippe /logout und druecke Enter. && agy')
      return { ok: true, interactive: true }
    }
    return { ok: false, error: 'noCli' }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}
