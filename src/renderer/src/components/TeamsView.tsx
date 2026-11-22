import { useTranslation } from 'react-i18next'
import { kindInfo } from '@shared/flows'
import { findLead } from '@shared/tree'
import { newTeam, useApp } from '../store/app'
import { Button, Card, Icon, PageHeader } from './ui'

export default function TeamsView(): JSX.Element {
  const { t, i18n } = useTranslation()
  const lang = i18n.language as 'de' | 'en'
  const { teams, saveTeam, deleteTeam, setView } = useApp()

  const create = async (): Promise<void> => {
    const team = newTeam(t('teams.newName'))
    await saveTeam(team)
    setView({ name: 'editor', teamId: team.id })
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-4xl px-8 py-12">
        <PageHeader
          title={t('teams.title')}
          subtitle={t('teams.subtitle')}
          actions={
            <Button variant="primary" onClick={() => void create()}>
              <Icon.Plus size={16} />
              {t('teams.new')}
            </Button>
          }
        />
        {teams.length === 0 ? (
          <Card className="flex flex-col items-center gap-4 border-dashed px-6 py-16 text-center">
            <span className="text-accent">
              <Icon.Team size={36} />
            </span>
            <p className="text-muted">{t('teams.empty')}</p>
            <Button variant="primary" onClick={() => void create()}>
              <Icon.Plus size={16} />
              {t('teams.new')}
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {teams.map((team) => {
              const root = findLead(team)
              const roles = [...new Set(team.nodes.map((n) => n.role))]
              return (
                <Card key={team.id} className="group p-5 transition-colors hover:border-muted/40">
                  <button className="block w-full text-left" onClick={() => setView({ name: 'editor', teamId: team.id })}>
                    <div className="font-serif text-xl">{team.name}</div>
                    <div className="mt-1 text-sm text-muted">
                      {t('teams.boxes', { count: team.nodes.length })}
                      {root && ` · ${t('editor.lead')}: ${root.label?.trim() || kindInfo(root.role).name[lang]}`}
                    </div>
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {roles.map((r) => (
                        <span key={r} className="rounded-full bg-subtle px-2.5 py-0.5 text-xs">
                          <span style={{ color: kindInfo(r).color }}>{kindInfo(r).icon}</span> {kindInfo(r).name[lang]}
                        </span>
                      ))}
                    </div>
                  </button>
                  <div className="mt-4 flex gap-2 border-t border-line pt-3">
                    <Button variant="ghost" className="px-2.5 py-1" onClick={() => setView({ name: 'editor', teamId: team.id })}>
                      {t('common.edit')}
                    </Button>
                    <Button
                      variant="ghost"
                      className="ml-auto px-2.5 py-1 text-err"
                      onClick={() => {
                        if (confirm(t('teams.confirmDelete', { name: team.name }))) void deleteTeam(team.id)
                      }}
                    >
                      <Icon.Trash size={15} />
                    </Button>
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
