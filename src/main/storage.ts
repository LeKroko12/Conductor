import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'fs'
import { join } from 'path'
import type { Chat, Settings, Team } from '@shared/types'

function dataDir(): string {
  const dir = join(app.getPath('userData'), 'data')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

function readJson<T>(file: string, fallback: T): T {
  const p = join(dataDir(), file)
  if (!existsSync(p)) return fallback
  try {
    return JSON.parse(readFileSync(p, 'utf8')) as T
  } catch {
    return fallback
  }
}

function writeJson(file: string, value: unknown): void {
  const p = join(dataDir(), file)
  const tmp = p + '.tmp'
  writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8')
  renameSync(tmp, p)
}

export function defaultWorkDir(): string {
  const dir = join(app.getPath('documents'), 'KI-Team-Arbeitsordner')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

export const storage = {
  getTeams: (): Team[] => readJson<Team[]>('teams.json', []),
  saveTeams: (teams: Team[]): void => writeJson('teams.json', teams),
  getChats: (): Chat[] => readJson<Chat[]>('chats.json', []),
  saveChats: (chats: Chat[]): void => writeJson('chats.json', chats),
  getSettings: (): Settings => {
    const s = readJson<Partial<Settings>>('settings.json', {})
    return {
      language: s.language ?? (app.getLocale().startsWith('de') ? 'de' : 'en'),
      theme: s.theme ?? 'light',
      workDir: s.workDir ?? defaultWorkDir(),
      allowEdits: s.allowEdits ?? false,
      accent: s.accent ?? 'orange'
    }
  },
  saveSettings: (s: Settings): void => writeJson('settings.json', s)
}
