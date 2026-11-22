import { DEFAULT_MODELS } from '@shared/models'
import type { ModelInfo, ProviderStatus } from '@shared/types'
import { cliError, parseJsonLine, runProcess, which } from './proc'
import { flattenPrompt, type Provider, type RunArgs } from './types'

/**
 * Gemini per Abo läuft über die Antigravity-CLI (`agy`), da das alte Gemini-CLI
 * persönliche Abos nicht mehr unterstützt. Das Effort-Level steckt hier im
 * Modellnamen (z. B. "… (High)"), deshalb gibt es keinen eigenen Effort-Regler.
 */
let exe: string | null | undefined
let cachedModels: ModelInfo[] | null = null

async function findExe(): Promise<string | null> {
  if (exe === undefined) exe = await which('agy')
  return exe
}

// Windows-Kommandozeilen sind auf ~32k Zeichen begrenzt.
const MAX_PROMPT = 30000

async function fetchModels(path: string): Promise<ModelInfo[]> {
  const r = await runProcess({ cmd: path, args: ['models'] })
  if (r.code !== 0) throw cliError('Antigravity', r)
  const models: ModelInfo[] = []
  for (const line of r.stdout.split(/\r?\n/)) {
    const [id, name] = line.split('\t')
    if (id && name && !id.includes(' ')) {
      models.push({ provider: 'gemini-cli', id: id.trim(), name: name.trim(), effortLevels: [] })
    }
  }
  return models
}

export const geminiCli: Provider = {
  async status(): Promise<ProviderStatus> {
    const path = await findExe()
    if (!path) return { id: 'gemini-cli', available: false, connected: false }
    try {
      cachedModels = await fetchModels(path)
      return { id: 'gemini-cli', available: true, connected: cachedModels.length > 0, detail: 'Antigravity' }
    } catch {
      return { id: 'gemini-cli', available: true, connected: false }
    }
  },

  async listModels() {
    const path = await findExe()
    if (!cachedModels && path) {
      try {
        cachedModels = await fetchModels(path)
      } catch {
        /* Standardliste */
      }
    }
    return cachedModels?.length ? cachedModels : DEFAULT_MODELS['gemini-cli']
  },

  async run(a: RunArgs): Promise<string> {
    const path = await findExe()
    if (!path) throw new Error('Die Antigravity-CLI (agy) ist nicht installiert.')
    const prompt = flattenPrompt(a.system, a.messages)
    if (prompt.length > MAX_PROMPT) {
      throw new Error('Die Anfrage ist zu lang für die Antigravity-CLI. Bitte nutze hier einen Gemini-API-Key.')
    }
    const args = ['-p', prompt, '--model', a.model, '--output-format', 'json']
    if (a.allowEdits) args.push('--mode', 'accept-edits')
    const r = await runProcess({ cmd: path, args, cwd: a.cwd, signal: a.signal })
    const json = parseJsonLine(r.stdout.trim().split(/\r?\n/).pop() ?? '')
    if (json?.status === 'SUCCESS' && typeof json.response === 'string') {
      const text = json.response.trim()
      a.onToken?.(text)
      return text
    }
    if (json?.error) throw new Error(`Antigravity: ${String(json.error)}`)
    throw cliError('Antigravity', r)
  }
}
