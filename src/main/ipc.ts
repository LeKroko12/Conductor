import { BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { parseModelKey } from '@shared/models'
import type { Chat, ProviderId, RunEvent, RunRequest, Settings, Team } from '@shared/types'
import { allStatuses, cliLogout, connectedModels, providers, startCliLogin } from './providers'
import { testApiKey } from './providers/apiProviders'
import { planTeam, runTeam, StoppedByUser, type ApprovalAnswer } from './orchestrator/runTeam'
import { secrets } from './secrets'
import { storage } from './storage'

const running = new Map<string, AbortController>()
/** Offene Freigaben: "runId:nodeId" → Antwort-Funktion */
const approvals = new Map<string, (a: ApprovalAnswer) => void>()

function send(win: BrowserWindow, ev: RunEvent): void {
  if (!win.isDestroyed()) win.webContents.send('run:event', ev)
}

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

async function startRun(win: BrowserWindow, req: RunRequest): Promise<void> {
  const ctrl = new AbortController()
  running.set(req.runId, ctrl)
  const settings = storage.getSettings()
  const onToken = (text: string): void => send(win, { type: 'token', runId: req.runId, text })
  try {
    if (req.target.startsWith('model:')) {
      const { provider, model } = parseModelKey(req.target.slice('model:'.length))
      const info = (await providers[provider].listModels()).find((m) => m.id === model)
      const content = await providers[provider].run({
        model,
        effort: info?.effortLevels.length ? (info.effortLevels.includes('high') ? 'high' : info.effortLevels[0]) : null,
        system: req.planMode
          ? 'PLAN MODE: Do not execute anything. Only produce a clear step-by-step plan for the request, in the language of the user.'
          : '',
        messages: req.history,
        signal: ctrl.signal,
        cwd: settings.workDir,
        allowEdits: settings.allowEdits && !req.planMode,
        onToken
      })
      send(win, { type: 'done', runId: req.runId, content, isPlan: req.planMode })
      return
    }

    const teamId = req.target.slice('team:'.length)
    const team = storage.getTeams().find((t) => t.id === teamId)
    if (!team) throw new Error('Team nicht gefunden.')

    const deps = {
      signal: ctrl.signal,
      requestApproval: (nodeId: string, label: string, content: string) =>
        new Promise<ApprovalAnswer>((resolve, reject) => {
          const key = `${req.runId}:${nodeId}`
          const onAbort = (): void => {
            approvals.delete(key)
            reject(new Error('aborted'))
          }
          ctrl.signal.addEventListener('abort', onAbort, { once: true })
          approvals.set(key, (a) => {
            ctrl.signal.removeEventListener('abort', onAbort)
            approvals.delete(key)
            send(win, { type: 'approval', runId: req.runId, request: null })
            resolve(a)
          })
          send(win, { type: 'approval', runId: req.runId, request: { runId: req.runId, nodeId, label, content } })
        }),
      emit: (state: import('@shared/types').RunNodeState) =>
        send(win, { type: 'node', runId: req.runId, state }),
      call: (node: Team['nodes'][number], system: string, prompt: string, tok?: (t: string) => void) => {
        if (!node.model) throw new Error('Box ohne Modell')
        return providers[node.model.provider].run({
          model: node.model.model,
          effort: node.effort,
          system,
          messages: [{ role: 'user', content: prompt }],
          signal: ctrl.signal,
          cwd: settings.workDir,
          allowEdits: settings.allowEdits && !req.planMode,
          onToken: tok
        })
      }
    }
    const fn = req.planMode ? planTeam : runTeam
    const { content, log } = await fn(team, req.history, deps, onToken)
    send(win, { type: 'done', runId: req.runId, content, run: log, isPlan: req.planMode })
  } catch (e) {
    const msg = ctrl.signal.aborted
      ? 'aborted'
      : e instanceof StoppedByUser
        ? `stoppedByUser:${e.message}`
        : errorMessage(e)
    // laufende Teil-Aufrufe ebenfalls beenden
    ctrl.abort()
    send(win, { type: 'error', runId: req.runId, message: msg })
  } finally {
    running.delete(req.runId)
  }
}

export function registerIpc(getWin: () => BrowserWindow | null): void {
  ipcMain.handle('teams:list', () => storage.getTeams())
  ipcMain.handle('teams:save', (_e, teams: Team[]) => storage.saveTeams(teams))
  ipcMain.handle('chats:list', () => storage.getChats())
  ipcMain.handle('chats:save', (_e, chats: Chat[]) => storage.saveChats(chats))
  ipcMain.handle('settings:get', () => storage.getSettings())
  ipcMain.handle('settings:save', (_e, s: Settings) => storage.saveSettings(s))

  ipcMain.handle('providers:status', () => allStatuses())
  ipcMain.handle('providers:models', () => connectedModels())
  ipcMain.handle('providers:login', (_e, id: ProviderId) => startCliLogin(id))
  ipcMain.handle('providers:setKey', async (_e, id: ProviderId, key: string | null) => {
    if (!key) {
      secrets.set(id, null)
      return { ok: true }
    }
    try {
      await testApiKey(id, key.trim())
      secrets.set(id, key.trim())
      return { ok: true }
    } catch (e) {
      return { ok: false, error: errorMessage(e) }
    }
  })

  ipcMain.handle('run:start', (_e, req: RunRequest) => {
    const win = getWin()
    if (win) void startRun(win, req)
  })
  ipcMain.handle('run:stop', (_e, runId: string) => running.get(runId)?.abort())
  ipcMain.handle('run:approve', (_e, runId: string, nodeId: string, answer: ApprovalAnswer) => {
    approvals.get(`${runId}:${nodeId}`)?.(answer)
  })
  ipcMain.handle('providers:logout', (_e, id: ProviderId) => cliLogout(id))

  ipcMain.handle('dialog:pickFolder', async () => {
    const win = getWin()
    const r = win
      ? await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] })
      : await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] })
    return r.canceled ? null : r.filePaths[0]
  })
  ipcMain.handle('shell:openPath', (_e, p: string) => shell.openPath(p))
}
