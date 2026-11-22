import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type {
  Chat,
  ModelInfo,
  ProviderId,
  ProviderStatus,
  RunEvent,
  RunRequest,
  Settings,
  Team
} from '@shared/types'

const api = {
  teams: {
    list: (): Promise<Team[]> => ipcRenderer.invoke('teams:list'),
    save: (teams: Team[]): Promise<void> => ipcRenderer.invoke('teams:save', teams)
  },
  chats: {
    list: (): Promise<Chat[]> => ipcRenderer.invoke('chats:list'),
    save: (chats: Chat[]): Promise<void> => ipcRenderer.invoke('chats:save', chats)
  },
  settings: {
    get: (): Promise<Settings> => ipcRenderer.invoke('settings:get'),
    save: (s: Settings): Promise<void> => ipcRenderer.invoke('settings:save', s)
  },
  providers: {
    status: (): Promise<ProviderStatus[]> => ipcRenderer.invoke('providers:status'),
    models: (): Promise<ModelInfo[]> => ipcRenderer.invoke('providers:models'),
    login: (id: ProviderId): Promise<{ ok: boolean; reason?: string }> =>
      ipcRenderer.invoke('providers:login', id),
    logout: (id: ProviderId): Promise<{ ok: boolean; interactive?: boolean; error?: string }> =>
      ipcRenderer.invoke('providers:logout', id),
    setKey: (id: ProviderId, key: string | null): Promise<{ ok: boolean; error?: string }> =>
      ipcRenderer.invoke('providers:setKey', id, key)
  },
  run: {
    start: (req: RunRequest): Promise<void> => ipcRenderer.invoke('run:start', req),
    stop: (runId: string): Promise<void> => ipcRenderer.invoke('run:stop', runId),
    approve: (runId: string, nodeId: string, answer: { approved: boolean; comment?: string }): Promise<void> =>
      ipcRenderer.invoke('run:approve', runId, nodeId, answer),
    onEvent: (cb: (ev: RunEvent) => void): (() => void) => {
      const h = (_e: IpcRendererEvent, ev: RunEvent): void => cb(ev)
      ipcRenderer.on('run:event', h)
      return () => ipcRenderer.removeListener('run:event', h)
    }
  },
  pickFolder: (): Promise<string | null> => ipcRenderer.invoke('dialog:pickFolder'),
  openPath: (p: string): Promise<string> => ipcRenderer.invoke('shell:openPath', p)
}

export type Api = typeof api

contextBridge.exposeInMainWorld('api', api)
