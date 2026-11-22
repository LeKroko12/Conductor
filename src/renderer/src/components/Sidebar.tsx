import { useTranslation } from 'react-i18next'
import { APP_NAME } from '@shared/constants'
import { useApp } from '../store/app'
import { Icon } from './ui'

export default function Sidebar(): JSX.Element {
  const { t } = useTranslation()
  const { chats, activeChatId, view, runs, newChat, selectChat, setView, deleteChat } = useApp()
  const busyChats = new Set(Object.values(runs).map((r) => r.chatId))

  const navItem = (active: boolean): string =>
    `flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors ${
      active ? 'bg-subtle font-medium text-ink' : 'text-ink/85 hover:bg-subtle'
    }`

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-line bg-sidebar">
      <div className="px-4 pb-3 pt-5">
        <div className="flex items-center gap-2 font-serif text-xl font-medium tracking-tight">
          <span className="text-accent">
            <Icon.Sparkle size={20} />
          </span>
          {APP_NAME}
        </div>
      </div>

      <nav className="space-y-0.5 px-2.5">
        <button className={navItem(false)} onClick={newChat}>
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent text-white">
            <Icon.Plus size={14} />
          </span>
          {t('nav.newChat')}
        </button>
        <button
          className={navItem(view.name === 'teams' || view.name === 'editor')}
          onClick={() => setView({ name: 'teams' })}
        >
          <Icon.Team />
          {t('nav.teams')}
        </button>
        <button className={navItem(view.name === 'accounts')} onClick={() => setView({ name: 'accounts' })}>
          <Icon.Key />
          {t('nav.accounts')}
        </button>
      </nav>

      <div className="mt-5 px-4 pb-1.5 text-xs font-medium text-muted">{t('nav.recent')}</div>
      <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2.5 pb-2">
        {chats.map((c) => (
          <div
            key={c.id}
            className={`group flex items-center rounded-lg ${
              view.name === 'chat' && activeChatId === c.id ? 'bg-subtle' : 'hover:bg-subtle'
            }`}
          >
            <button
              onClick={() => selectChat(c.id)}
              className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-1.5 text-left text-sm"
              title={c.title}
            >
              {busyChats.has(c.id) && <span className="pulse h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />}
              <span className="truncate">{c.title}</span>
            </button>
            <button
              onClick={() => void deleteChat(c.id)}
              className="mr-1 hidden rounded p-1 text-muted hover:text-err group-hover:block"
              title={t('chat.deleteChat')}
            >
              <Icon.Trash size={14} />
            </button>
          </div>
        ))}
      </div>

      <div className="border-t border-line p-2.5">
        <button className={navItem(view.name === 'settings')} onClick={() => setView({ name: 'settings' })}>
          <Icon.Settings />
          {t('nav.settings')}
        </button>
      </div>
    </aside>
  )
}
