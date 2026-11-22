import { DEFAULT_MODELS } from '@shared/models'
import type { ProviderStatus } from '@shared/types'
import { cliError, parseJsonLine, runProcess, which } from './proc'
import { flattenPrompt, type Provider, type RunArgs } from './types'

let exe: string | null | undefined

async function findExe(): Promise<string | null> {
  if (exe === undefined) exe = await which('claude')
  return exe
}

export const claudeCli: Provider = {
  async status(): Promise<ProviderStatus> {
    const path = await findExe()
    if (!path) return { id: 'claude-cli', available: false, connected: false }
    try {
      const r = await runProcess({ cmd: path, args: ['auth', 'status'] })
      const json = parseJsonLine(r.stdout.trim())
      const loggedIn = json?.loggedIn === true
      return {
        id: 'claude-cli',
        available: true,
        connected: loggedIn,
        detail: loggedIn ? String(json?.authMethod ?? '') : undefined
      }
    } catch {
      return { id: 'claude-cli', available: true, connected: false }
    }
  },

  async listModels() {
    return DEFAULT_MODELS['claude-cli']
  },

  async run(a: RunArgs): Promise<string> {
    const path = await findExe()
    if (!path) throw new Error('Claude Code ist nicht installiert.')
    const args = ['-p', '--output-format', 'stream-json', '--verbose', '--model', a.model]
    if (a.effort) args.push('--effort', a.effort)
    if (a.allowEdits) args.push('--permission-mode', 'acceptEdits')
    let result: string | null = null
    let streamed = ''
    let errorText: string | null = null
    const r = await runProcess({
      cmd: path,
      args,
      cwd: a.cwd,
      stdin: flattenPrompt(a.system, a.messages),
      signal: a.signal,
      onLine: (line) => {
        const ev = parseJsonLine(line)
        if (!ev) return
        if (ev.type === 'assistant') {
          const msg = ev.message as { content?: { type: string; text?: string }[] } | undefined
          for (const block of msg?.content ?? []) {
            if (block.type === 'text' && block.text) {
              const chunk = (streamed ? '\n\n' : '') + block.text
              streamed += chunk
              a.onToken?.(chunk)
            }
          }
        } else if (ev.type === 'result') {
          if (ev.is_error) errorText = String(ev.result ?? ev.subtype ?? 'Fehler')
          else if (typeof ev.result === 'string') result = ev.result
        }
      }
    })
    if (errorText) throw new Error(`Claude Code: ${errorText}`)
    if (result !== null) return result
    if (r.code !== 0) throw cliError('Claude Code', r)
    return streamed
  }
}
