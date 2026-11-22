import { useEffect } from 'react'
import { useApp } from './store/app'
import Sidebar from './components/Sidebar'
import ChatView from './components/ChatView'
import TeamsView from './components/TeamsView'
import TeamEditor from './components/TeamEditor'
import AccountsView from './components/AccountsView'
import SettingsView from './components/SettingsView'

export default function App(): JSX.Element {
  const ready = useApp((s) => s.ready)
  const view = useApp((s) => s.view)
  const init = useApp((s) => s.init)

  useEffect(() => {
    void init()
  }, [init])

  if (!ready) return <div className="h-full bg-bg" />

  return (
    <div className="flex h-full overflow-hidden">
      <Sidebar />
      <main className="relative flex min-w-0 flex-1 flex-col">
        {view.name === 'chat' && <ChatView />}
        {view.name === 'teams' && <TeamsView />}
        {view.name === 'editor' && <TeamEditor key={view.teamId} teamId={view.teamId} />}
        {view.name === 'accounts' && <AccountsView />}
        {view.name === 'settings' && <SettingsView />}
      </main>
    </div>
  )
}
