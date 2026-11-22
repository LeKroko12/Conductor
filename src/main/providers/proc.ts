import { spawn, execFile } from 'child_process'
import { existsSync } from 'fs'

export interface ProcOptions {
  cmd: string
  args: string[]
  cwd?: string
  stdin?: string
  signal?: AbortSignal
  /** .cmd-Skripte unter Windows brauchen eine Shell */
  shell?: boolean
  onLine?: (line: string) => void
}

export interface ProcResult {
  code: number | null
  stdout: string
  stderr: string
}

/** Startet einen Prozess, liest stdout zeilenweise und beendet ihn bei Abbruch. */
export function runProcess(o: ProcOptions): Promise<ProcResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(o.cmd, o.args, {
      cwd: o.cwd,
      shell: o.shell ?? false,
      windowsHide: true,
      env: { ...process.env, NO_COLOR: '1' }
    })
    let stdout = ''
    let stderr = ''
    let buf = ''
    const onAbort = (): void => {
      if (process.platform === 'win32' && child.pid) {
        // ganzen Prozessbaum beenden
        spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true })
      } else child.kill()
      reject(new Error('aborted'))
    }
    if (o.signal) {
      if (o.signal.aborted) return onAbort()
      o.signal.addEventListener('abort', onAbort, { once: true })
    }
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (d: string) => {
      stdout += d
      if (!o.onLine) return
      buf += d
      let i: number
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim()
        buf = buf.slice(i + 1)
        if (line) o.onLine(line)
      }
    })
    child.stderr.on('data', (d: string) => (stderr += d))
    child.on('error', (e) => reject(e))
    child.on('close', (code) => {
      o.signal?.removeEventListener('abort', onAbort)
      if (o.onLine && buf.trim()) o.onLine(buf.trim())
      resolve({ code, stdout, stderr })
    })
    if (o.stdin !== undefined) {
      child.stdin.write(o.stdin, 'utf8')
    }
    child.stdin.end()
  })
}

/** Findet eine ausführbare Datei über `where` (Windows) bzw. `which`. */
export function which(name: string): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(process.platform === 'win32' ? 'where' : 'which', [name], { windowsHide: true }, (err, out) => {
      if (err) return resolve(null)
      const first = out.split(/\r?\n/).map((s) => s.trim()).find((s) => s && existsSync(s))
      resolve(first ?? null)
    })
  })
}

/** Öffnet ein neues Konsolenfenster mit dem Befehl (für interaktive Logins). */
export function openConsole(command: string): void {
  if (process.platform === 'win32') {
    spawn('cmd.exe', ['/c', 'start', '""', 'cmd.exe', '/k', command], {
      detached: true,
      stdio: 'ignore',
      shell: false
    }).unref()
  } else {
    spawn('x-terminal-emulator', ['-e', command], { detached: true, stdio: 'ignore' }).unref()
  }
}

export function parseJsonLine(line: string): Record<string, unknown> | null {
  try {
    const v = JSON.parse(line)
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : null
  } catch {
    return null
  }
}

export function cliError(name: string, r: ProcResult): Error {
  const msg = (r.stderr || r.stdout).trim().split(/\r?\n/).slice(-5).join('\n')
  return new Error(`${name} (Exit ${r.code}): ${msg || 'unbekannter Fehler'}`)
}
