import { existsSync, readFileSync } from 'fs'
import { homedir } from 'os'
import { join } from 'path'
import { DEFAULT_MODELS, EFFORTS } from '@shared/models'
import type { ModelInfo, ProviderStatus } from '@shared/types'
import { cliError, parseJsonLine, runProcess, which } from './proc'
import { flattenPrompt, type Provider, type RunArgs } from './types'

let exe: string | null | undefined

async function findExe(): Promise<string | null> {
  if (exe === undefined) exe = await which('codex')
  return exe
}

// codex ist unter Windows ein .cmd-Skript → per Shell starten.
// Alle Argumente sind feste Wörter ohne Leerzeichen; der Prompt geht über stdin.
const SAFE = /^[\w.\-=:/]+$/

interface CachedModel {
  slug?: string
  display_name?: string
  visibility?: string
  supported_reasoning_levels?: ({ effort?: string } | string)[]
}

/** Codex legt die für das Abo verfügbaren Modelle in ~/.codex/models_cache.json ab. */
function readModelCache(): ModelInfo[] | null {
  const file = join(process.env.CODEX_HOME ?? join(homedir(), '.codex'), 'models_cache.json')
  if (!existsSync(file)) return null
  try {
    const json = JSON.parse(readFileSync(file, 'utf8')) as { models?: CachedModel[] }
    const list = (json.models ?? [])
      .filter((m) => m.slug && m.visibility !== 'hide' && SAFE.test(m.slug))
      .map((m) => {
        const levels = (m.supported_reasoning_levels ?? []).map((l) => (typeof l === 'string' ? l : l.effort))
        return {
          provider: 'codex-cli' as const,
          id: m.slug!,
          name: m.display_name ?? m.slug!,
          effortLevels: EFFORTS.filter((e) => levels.includes(e))
        }
      })
    return list.length ? list : null
  } catch {
    return null
  }
}

export const codexCli: Provider = {
  async status(): Promise<ProviderStatus> {
    const path = await findExe()
    if (!path) return { id: 'codex-cli', available: false, connected: false }
    try {
      const r = await runProcess({ cmd: 'codex', args: ['login', 'status'], shell: true })
      const out = (r.stdout + r.stderr).trim()
      const ok = r.code === 0 && /logged in/i.test(out)
      return { id: 'codex-cli', available: true, connected: ok, detail: ok ? out.split('\n')[0] : undefined }
    } catch {
      return { id: 'codex-cli', available: true, connected: false }
    }
  },

  async listModels() {
    return readModelCache() ?? DEFAULT_MODELS['codex-cli']
  },

  async run(a: RunArgs): Promise<string> {
    if (!(await findExe())) throw new Error('Codex ist nicht installiert.')
    if (!SAFE.test(a.model)) throw new Error(`Ungültiger Modellname: ${a.model}`)
    const args = ['exec', '--json', '--skip-git-repo-check', '-m', a.model]
    if (a.effort) args.push('-c', `model_reasoning_effort=${a.effort}`)
    args.push('--sandbox', a.allowEdits ? 'workspace-write' : 'read-only')
    args.push('-')
    const messages: string[] = []
    let errorText: string | null = null
    const r = await runProcess({
      cmd: 'codex',
      args,
      shell: true,
      cwd: a.cwd,
      stdin: flattenPrompt(a.system, a.messages),
      signal: a.signal,
      onLine: (line) => {
        const ev = parseJsonLine(line)
        if (!ev) return
        const item = ev.item as { type?: string; text?: string } | undefined
        if (ev.type === 'item.completed' && item?.type === 'agent_message' && item.text) {
          a.onToken?.((messages.length ? '\n\n' : '') + item.text)
          messages.push(item.text)
        } else if (ev.type === 'error' || ev.type === 'turn.failed') {
          const err = ev.error as { message?: string } | undefined
          errorText = String(ev.message ?? err?.message ?? 'Fehler')
        }
      }
    })
    if (messages.length) return messages[messages.length - 1]
    if (errorText) throw new Error(`Codex: ${errorText}`)
    throw cliError('Codex', r)
  }
}
