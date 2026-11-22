import type { Effort, ModelInfo, ProviderId, Vendor } from './types'

export const PROVIDERS: ProviderId[] = [
  'claude-cli',
  'anthropic-api',
  'codex-cli',
  'openai-api',
  'gemini-cli',
  'google-api'
]

export const PROVIDER_VENDOR: Record<ProviderId, Vendor> = {
  'claude-cli': 'anthropic',
  'anthropic-api': 'anthropic',
  'codex-cli': 'openai',
  'openai-api': 'openai',
  'gemini-cli': 'google',
  'google-api': 'google'
}

export const PROVIDER_KIND: Record<ProviderId, 'cli' | 'api'> = {
  'claude-cli': 'cli',
  'codex-cli': 'cli',
  'gemini-cli': 'cli',
  'anthropic-api': 'api',
  'openai-api': 'api',
  'google-api': 'api'
}

export const PROVIDER_LABEL: Record<ProviderId, { de: string; en: string }> = {
  'claude-cli': { de: 'Claude (Abo)', en: 'Claude (subscription)' },
  'anthropic-api': { de: 'Claude (API)', en: 'Claude (API)' },
  'codex-cli': { de: 'ChatGPT (Abo)', en: 'ChatGPT (subscription)' },
  'openai-api': { de: 'OpenAI (API)', en: 'OpenAI (API)' },
  'gemini-cli': { de: 'Antigravity (Abo)', en: 'Antigravity (subscription)' },
  'google-api': { de: 'Gemini (API)', en: 'Gemini (API)' }
}

export const VENDOR_PROVIDERS: Record<Vendor, { cli: ProviderId; api: ProviderId; name: string }> = {
  anthropic: { cli: 'claude-cli', api: 'anthropic-api', name: 'Claude' },
  openai: { cli: 'codex-cli', api: 'openai-api', name: 'ChatGPT / OpenAI' },
  google: { cli: 'gemini-cli', api: 'google-api', name: 'Gemini' }
}

export const EFFORTS: Effort[] = ['low', 'medium', 'high', 'max']
const NO_MAX: Effort[] = ['low', 'medium', 'high']

const CLAUDE = [
  { id: 'claude-opus-5-5', name: 'Claude Opus 5.5' },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5' },
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5' },
  { id: 'claude-fable-5-2', name: 'Claude Fable 5.2' }
]
const OPENAI = [
  { id: 'gpt-6-luna', name: 'GPT-6-Luna' },
  { id: 'gpt-5.6-terra', name: 'GPT-5.6-Terra' },
  { id: 'gpt-5.6-luna', name: 'GPT-5.6-Luna' }
]
const GEMINI = [
  { id: 'gemini-4-neon-high', name: 'Gemini 4 Neon (High)' },
  { id: 'gemini-3.8-flash-medium', name: 'Gemini 3.8 Flash (Medium)' }
]

/** Standard-Listen; API-Anbieter ergänzen sie wenn möglich live. */
export const DEFAULT_MODELS: Record<ProviderId, ModelInfo[]> = {
  'claude-cli': CLAUDE.map((m) => ({ ...m, provider: 'claude-cli', effortLevels: EFFORTS })),
  'anthropic-api': CLAUDE.map((m) => ({ ...m, provider: 'anthropic-api', effortLevels: EFFORTS })),
  'codex-cli': OPENAI.map((m) => ({ ...m, provider: 'codex-cli', effortLevels: NO_MAX })),
  'openai-api': OPENAI.map((m) => ({ ...m, provider: 'openai-api', effortLevels: NO_MAX })),
  'gemini-cli': GEMINI.map((m) => ({ ...m, provider: 'gemini-cli', effortLevels: [] })),
  'google-api': GEMINI.map((m) => ({ ...m, provider: 'google-api', effortLevels: NO_MAX }))
}

export function modelKey(provider: ProviderId, model: string): string {
  return `${provider}:${model}`
}

export function parseModelKey(key: string): { provider: ProviderId; model: string } {
  const i = key.indexOf(':')
  return { provider: key.slice(0, i) as ProviderId, model: key.slice(i + 1) }
}
