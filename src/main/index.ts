import { app, BrowserWindow, shell } from 'electron'
import { cpSync, existsSync } from 'fs'
import { join } from 'path'
import { APP_NAME } from '@shared/constants'
import { registerIpc } from './ipc'

let win: BrowserWindow | null = null

function createWindow(): void {
  win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 960,
    minHeight: 620,
    title: APP_NAME,
    backgroundColor: '#FAF9F5',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  win.on('ready-to-show', () => win?.show())
  // Externe Links im Browser öffnen
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  if (process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.setName(APP_NAME)

/**
 * Die App hieß früher „Name“. Beim ersten Start unter neuem Namen werden
 * Teams, Chats, Einstellungen und API-Keys aus dem alten Datenordner übernommen.
 */
function migrateOldData(): void {
  const current = app.getPath('userData')
  const old = join(app.getPath('appData'), 'Name')
  if (old === current || !existsSync(old)) return
  for (const entry of ['data', 'secrets.json']) {
    const from = join(old, entry)
    const to = join(current, entry)
    if (existsSync(from) && !existsSync(to)) {
      try {
        cpSync(from, to, { recursive: true })
      } catch {
        /* Übernahme ist optional */
      }
    }
  }
}
migrateOldData()
app.whenReady().then(() => {
  registerIpc(() => win)
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
