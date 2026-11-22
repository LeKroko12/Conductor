import Anthropic from '@anthropic-ai/sdk'
import OpenAI from 'openai'
import { GoogleGenAI } from '@google/genai'
import { DEFAULT_MODELS, EFFORTS } from '@shared/models'
import type { Effort, ModelInfo, ProviderId, ProviderStatus } from '@shared/types'
import { secrets } from '../secrets'
import type { Provider, RunArgs } from './types'

function requireKey(id: ProviderId): string {
  const key = secrets.get(id)
  if (!key) throw new Error('Kein API-Key hinterlegt.')
  return key
}

function keyStatus(id: ProviderId): Promise<ProviderStatus> {
  const has = secrets.has(id)
  return Promise.resolve({ id, available: has, connected: has })
}

/** Standardliste + live gefundene Modelle (ohne Duplikate). */
function merge(defaults: ModelInfo[], live: ModelInfo[]): ModelInfo[] {
  const seen = new Set(defaults.map((m) => m.id))
  return [...defaults, ...live.filter((m) => !seen.has(m.id))]
}

// Modelle mit serverseitigem Refusal-Fallback
const FALLBACK_MODELS = new Set(['claude-fable-5-2', 'claude-opus-5-5', 'claude-sonnet-5-5'])

export const anthropicApi: Provider = {
  status: () => keyStatus('anthropic-api'),

  async listModels() {
    const defaults = DEFAULT_MODELS['anthropic-api']
    if (!secrets.has('anthropic-api')) return defaults
    try {
      const client = new Anthropic({ apiKey: requireKey('anthropic-api') })
      const live: ModelInfo[] = []
      for await (const m of client.models.list()) {
        live.push({ provider: 'anthropic-api', id: m.id, name: m.display_name, effortLevels: EFFORTS })
      }
      return merge(defaults, live)
    } catch {
      return defaults
    }
  },

  async run(a: RunArgs): Promise<string> {
    const client = new Anthropic({ apiKey: requireKey('anthropic-api') })
    const useFallback = FALLBACK_MODELS.has(a.model)
    const stream = client.beta.messages.stream(
      {
        model: a.model,
        max_tokens: 64000,
        system: a.system || undefined,
        messages: a.messages.map((m) => ({ role: m.role, content: m.content })),
        ...(a.effort ? { output_config: { effort: a.effort } } : {}),
        ...(useFallback
          ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as never }
          : {})
      },
      { signal: a.signal }
    )
    stream.on('text', (t) => a.onToken?.(t))
    const msg = await stream.finalMessage()
    if (msg.stop_reason === 'refusal') throw new Error('Claude hat die Anfrage abgelehnt.')
    return msg.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('')
  }
}

export const openaiApi: Provider = {
  status: () => keyStatus('openai-api'),

  async listModels() {
    const defaults = DEFAULT_MODELS['openai-api']
    if (!secrets.has('openai-api')) return defaults
    try {
      const client = new OpenAI({ apiKey: requireKey('openai-api') })
      const live: ModelInfo[] = []
      for await (const m of client.models.list()) {
        if (/^(gpt-5|o\d)/.test(m.id)) {
          live.push({ provider: 'openai-api', id: m.id, name: m.id, effortLevels: ['low', 'medium', 'high'] })
        }
      }
      return merge(defaults, live)
    } catch {
      return defaults
    }
  },

  async run(a: RunArgs): Promise<string> {
    const client = new OpenAI({ apiKey: requireKey('openai-api') })
    const effort = a.effort === 'max' ? 'high' : a.effort
    const stream = await client.chat.completions.create(
      {
        model: a.model,
        stream: true,
        messages: [
          ...(a.system ? [{ role: 'system' as const, content: a.system }] : []),
          ...a.messages.map((m) => ({ role: m.role, content: m.content }))
        ],
        ...(effort ? { reasoning_effort: effort } : {})
      },
      { signal: a.signal }
    )
    let out = ''
    for await (const chunk of stream) {
      const t = chunk.choices[0]?.delta?.content
      if (t) {
        out += t
        a.onToken?.(t)
      }
    }
    return out
  }
}

const THINKING_BUDGET: Record<Effort, number> = { low: 1024, medium: 8192, high: 24576, max: 32768 }

export const googleApi: Provider = {
  status: () => keyStatus('google-api'),

  async listModels() {
    const defaults = DEFAULT_MODELS['google-api']
    if (!secrets.has('google-api')) return defaults
    try {
      const ai = new GoogleGenAI({ apiKey: requireKey('google-api') })
      const live: ModelInfo[] = []
      const pager = await ai.models.list()
      for await (const m of pager) {
        const id = (m.name ?? '').replace(/^models\//, '')
        if (id.startsWith('gemini')) {
          live.push({ provider: 'google-api', id, name: m.displayName ?? id, effortLevels: ['low', 'medium', 'high'] })
        }
      }
      return merge(defaults, live)
    } catch {
      return defaults
    }
  },

  async run(a: RunArgs): Promise<string> {
    const ai = new GoogleGenAI({ apiKey: requireKey('google-api') })
    const stream = await ai.models.generateContentStream({
      model: a.model,
      contents: a.messages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      })),
      config: {
        abortSignal: a.signal,
        ...(a.system ? { systemInstruction: a.system } : {}),
        ...(a.effort ? { thinkingConfig: { thinkingBudget: THINKING_BUDGET[a.effort] } } : {})
      }
    })
    let out = ''
    for await (const chunk of stream) {
      const t = chunk.text
      if (t) {
        out += t
        a.onToken?.(t)
      }
    }
    return out
  }
}

/** Prüft einen API-Key mit einer kostenlosen Modell-Abfrage. */
export async function testApiKey(id: ProviderId, key: string): Promise<void> {
  if (id === 'anthropic-api') {
    await new Anthropic({ apiKey: key }).models.list({ limit: 1 })
  } else if (id === 'openai-api') {
    await new OpenAI({ apiKey: key }).models.list()
  } else if (id === 'google-api') {
    await new GoogleGenAI({ apiKey: key }).models.list({ config: { pageSize: 1 } })
  } else {
    throw new Error('Kein API-Anbieter')
  }
}
