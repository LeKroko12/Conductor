import type { ChatTurn, Effort, ModelInfo, ProviderStatus } from '@shared/types'

export interface RunArgs {
  model: string
  effort: Effort | null
  system: string
  messages: ChatTurn[]
  signal: AbortSignal
  cwd: string
  allowEdits: boolean
  onToken?: (text: string) => void
}

export interface Provider {
  status(): Promise<ProviderStatus>
  listModels(): Promise<ModelInfo[]>
  run(args: RunArgs): Promise<string>
}

/** Für CLIs: Verlauf + System-Anweisung zu einem einzigen Text zusammenfassen. */
export function flattenPrompt(system: string, messages: ChatTurn[]): string {
  const last = messages[messages.length - 1]
  const earlier = messages.slice(0, -1)
  let out = ''
  if (system) out += `<instructions>\n${system}\n</instructions>\n\n`
  if (earlier.length) {
    out += '<conversation_so_far>\n'
    for (const m of earlier) out += `[${m.role}]\n${m.content}\n\n`
    out += '</conversation_so_far>\n\n'
  }
  out += last ? last.content : ''
  return out
}
