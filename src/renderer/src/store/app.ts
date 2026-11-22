import { create } from 'zustand'
import { nanoid } from 'nanoid'
import type {
  ApprovalRequest,
  Chat,
  ChatMessage,
  ModelInfo,
  ProviderStatus,
  RunEvent,
  RunLog,
  Settings,
  Team
} from '@shared/types'
import i18n from '../i18n'

export type View =
  | { name: 'chat' }
  | { name: 'teams' }
  | { name: 'editor'; teamId: string }
  | { name: 'accounts' }
  | { name: 'settings' }

export interface ActiveRun {
  runId: string
  chatId: string
  text: string
  log: RunLog | null
  isPlan: boolean
  /** Offene Freigabe-Anfrage dieses Laufs */
  approval: ApprovalRequest | null
}

interface AppState {
  ready: boolean
  settings: Settings | null
  teams: Team[]
  chats: Chat[]
  statuses: ProviderStatus[]
  models: ModelInfo[]
  providersLoading: boolean
  view: View
  activeChatId: string | null
  /** Ziel für den nächsten neuen Chat */
  draftTarget: string | null
  runs: Record<string, ActiveRun> // runId → Lauf

  init(): Promise<void>
  setView(v: View): void
  refreshProviders(): Promise<void>
  saveSettings(s: Settings): Promise<void>
  saveTeam(t: Team): Promise<void>
  deleteTeam(id: string): Promise<void>
  newChat(): void
  selectChat(id: string): void
  deleteChat(id: string): Promise<void>
  setTarget(target: string): void
  send(text: string, planMode: boolean): Promise<void>
  stop(chatId: string): void
  answerApproval(runId: string, approved: boolean, comment?: string): void
  handleEvent(ev: RunEvent): void
}

const LAST_TARGET = 'lastTarget'

function applyTheme(s: Settings): void {
  document.documentElement.classList.toggle('dark', s.theme === 'dark')
  document.documentElement.dataset.accent = s.accent
  void i18n.changeLanguage(s.language)
  document.documentElement.lang = s.language
}

export const useApp = create<AppState>((set, get) => {
  const persistChats = (): void => {
    void window.api.chats.save(get().chats)
  }

  const updateChat = (id: string, fn: (c: Chat) => Chat): void => {
    set({ chats: get().chats.map((c) => (c.id === id ? fn(c) : c)) })
  }

  return {
    ready: false,
    settings: null,
    teams: [],
    chats: [],
    statuses: [],
    models: [],
    providersLoading: false,
    view: { name: 'chat' },
    activeChatId: null,
    draftTarget: localStorage.getItem(LAST_TARGET),
    runs: {},

    async init() {
      const [settings, teams, chats] = await Promise.all([
        window.api.settings.get(),
        window.api.teams.list(),
        window.api.chats.list()
      ])
      applyTheme(settings)
      set({ settings, teams, chats: chats.sort((a, b) => b.updatedAt - a.updatedAt), ready: true })
      window.api.run.onEvent((ev) => get().handleEvent(ev))
      void get().refreshProviders()
    },

    setView(view) {
      set({ view })
    },

    async refreshProviders() {
      set({ providersLoading: true })
      try {
        const statuses = await window.api.providers.status()
        set({ statuses })
        const models = await window.api.providers.models()
        set({ models })
      } finally {
        set({ providersLoading: false })
      }
    },

    async saveSettings(s) {
      applyTheme(s)
      set({ settings: s })
      await window.api.settings.save(s)
    },

    async saveTeam(team) {
      const exists = get().teams.some((t) => t.id === team.id)
      const teams = exists ? get().teams.map((t) => (t.id === team.id ? team : t)) : [...get().teams, team]
      set({ teams })
      await window.api.teams.save(teams)
    },

    async deleteTeam(id) {
      const teams = get().teams.filter((t) => t.id !== id)
      set({ teams })
      await window.api.teams.save(teams)
    },

    newChat() {
      set({ activeChatId: null, view: { name: 'chat' } })
    },

    selectChat(id) {
      set({ activeChatId: id, view: { name: 'chat' } })
    },

    async deleteChat(id) {
      const run = Object.values(get().runs).find((r) => r.chatId === id)
      if (run) void window.api.run.stop(run.runId)
      set({
        chats: get().chats.filter((c) => c.id !== id),
        activeChatId: get().activeChatId === id ? null : get().activeChatId
      })
      persistChats()
    },

    setTarget(target) {
      localStorage.setItem(LAST_TARGET, target)
      const id = get().activeChatId
      if (id) {
        updateChat(id, (c) => ({ ...c, target }))
        persistChats()
      }
      set({ draftTarget: target })
    },

    async send(text, planMode) {
      const content = text.trim()
      if (!content) return
      let chatId = get().activeChatId
      const target = chatId ? get().chats.find((c) => c.id === chatId)?.target : get().draftTarget
      if (!target) return
      const userMsg: ChatMessage = { id: nanoid(), role: 'user', content, createdAt: Date.now() }
      if (!chatId) {
        chatId = nanoid()
        const title = content.length > 48 ? content.slice(0, 48) + '…' : content
        const chat: Chat = { id: chatId, title, messages: [userMsg], target, updatedAt: Date.now() }
        set({ chats: [chat, ...get().chats], activeChatId: chatId })
      } else {
        updateChat(chatId, (c) => ({ ...c, messages: [...c.messages, userMsg], updatedAt: Date.now() }))
        // nach oben sortieren
        set({ chats: [...get().chats].sort((a, b) => b.updatedAt - a.updatedAt) })
      }
      persistChats()

      const chat = get().chats.find((c) => c.id === chatId)!
      const runId = nanoid()
      const isTeam = target.startsWith('team:')
      set({
        runs: {
          ...get().runs,
          [runId]: {
            runId,
            chatId,
            text: '',
            log: isTeam ? { teamId: target.slice(5), nodes: {} } : null,
            isPlan: planMode,
            approval: null
          }
        }
      })
      await window.api.run.start({
        runId,
        target,
        planMode,
        history: chat.messages.filter((m) => !m.error).map((m) => ({ role: m.role, content: m.content }))
      })
    },

    stop(chatId) {
      const run = Object.values(get().runs).find((r) => r.chatId === chatId)
      if (run) void window.api.run.stop(run.runId)
    },

    answerApproval(runId, approved, comment) {
      const run = get().runs[runId]
      if (!run?.approval) return
      void window.api.run.approve(runId, run.approval.nodeId, { approved, comment })
      set({ runs: { ...get().runs, [runId]: { ...run, approval: null } } })
    },

    handleEvent(ev) {
      const run = get().runs[ev.runId]
      if (!run) return
      if (ev.type === 'approval') {
        set({ runs: { ...get().runs, [ev.runId]: { ...run, approval: ev.request } } })
        return
      }
      if (ev.type === 'token') {
        set({ runs: { ...get().runs, [ev.runId]: { ...run, text: run.text + ev.text } } })
        return
      }
      if (ev.type === 'node') {
        const log = run.log ?? { teamId: '', nodes: {} }
        set({
          runs: {
            ...get().runs,
            [ev.runId]: { ...run, log: { ...log, nodes: { ...log.nodes, [ev.state.nodeId]: ev.state } } }
          }
        })
        return
      }
      // done / error → Nachricht anhängen und Lauf entfernen
      const msg: ChatMessage =
        ev.type === 'done'
          ? {
              id: nanoid(),
              role: 'assistant',
              content: ev.content,
              createdAt: Date.now(),
              run: ev.run ?? run.log ?? undefined,
              isPlan: ev.isPlan
            }
          : {
              id: nanoid(),
              role: 'assistant',
              content:
                ev.message === 'aborted'
                  ? i18n.t('chat.aborted')
                  : ev.message.startsWith('stoppedByUser:')
                    ? i18n.t('chat.stoppedByUser') +
                      (ev.message.slice(14).trim() ? ` „${ev.message.slice(14).trim()}“` : '')
                    : ev.message,
              createdAt: Date.now(),
              run: run.log ?? undefined,
              error: true
            }
      if (ev.type === 'error' && ev.message === 'aborted' && run.text) {
        msg.content = run.text + '\n\n_' + i18n.t('chat.aborted') + '_'
      }
      const runs = { ...get().runs }
      delete runs[ev.runId]
      set({ runs })
      updateChat(run.chatId, (c) => ({ ...c, messages: [...c.messages, msg], updatedAt: Date.now() }))
      persistChats()
    }
  }
})

export function newTeam(name: string): Team {
  return { id: nanoid(), name, nodes: [], edges: [], updatedAt: Date.now() }
}
