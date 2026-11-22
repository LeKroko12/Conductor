import { app, safeStorage } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { ProviderId } from '@shared/types'

type SecretMap = Partial<Record<ProviderId, string>>

const file = (): string => join(app.getPath('userData'), 'secrets.json')

function load(): SecretMap {
  if (!existsSync(file())) return {}
  try {
    return JSON.parse(readFileSync(file(), 'utf8')) as SecretMap
  } catch {
    return {}
  }
}

/** API-Keys werden mit Windows-DPAPI (safeStorage) verschlüsselt abgelegt. */
export const secrets = {
  get(id: ProviderId): string | undefined {
    const enc = load()[id]
    if (!enc) return undefined
    try {
      return safeStorage.decryptString(Buffer.from(enc, 'base64'))
    } catch {
      return undefined
    }
  },
  set(id: ProviderId, key: string | null): void {
    const map = load()
    if (key) map[id] = safeStorage.encryptString(key).toString('base64')
    else delete map[id]
    writeFileSync(file(), JSON.stringify(map), 'utf8')
  },
  has(id: ProviderId): boolean {
    return !!load()[id]
  }
}
