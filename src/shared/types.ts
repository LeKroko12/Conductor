export type ProviderId =
  | 'claude-cli'
  | 'codex-cli'
  | 'gemini-cli'
  | 'anthropic-api'
  | 'openai-api'
  | 'google-api'

export type Vendor = 'anthropic' | 'openai' | 'google'

export type Effort = 'low' | 'medium' | 'high' | 'max'

export type RoleId =
  | 'architect'
  | 'distributor'
  | 'worker'
  | 'tester'
  | 'researcher'
  | 'reviewer'
  | 'summarizer'

/** Ablauf-Boxen (zweite Spalte im Team-Editor) */
export type FlowId = 'wait' | 'approval' | 'loop' | 'switch'

/** Art einer Box: Rolle (KI-Agent) oder Ablauf-Box */
export type NodeKind = RoleId | FlowId

export interface NodeConfig {
  /** Warten: Pause in Sekunden, bevor weitergegeben wird */
  delaySec?: number
  /** Schleife: maximale Wiederholungen */
  maxRounds?: number
  /** Schleife: Bedingung, die erfüllt sein muss */
  criterion?: string
}

/** Ein Modell = Anbieterweg + Modell-ID */
export interface ModelRef {
  provider: ProviderId
  model: string
}

export interface TeamNode {
  id: string
  role: NodeKind
  label?: string
  model: ModelRef | null
  effort: Effort
  extraPrompt?: string
  config?: NodeConfig
  position: { x: number; y: number }
}

export interface TeamEdge {
  id: string
  source: string // gibt sein Ergebnis weiter …
  target: string // … an diese Box
}

export interface Team {
  id: string
  name: string
  nodes: TeamNode[]
  edges: TeamEdge[]
  updatedAt: number
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  createdAt: number
  /** Bei Antworten aus einem Team-Lauf: Protokoll der Schritte */
  run?: RunLog
  /** Antwort war ein Plan (Plan-Modus) */
  isPlan?: boolean
  error?: boolean
}

export interface Chat {
  id: string
  title: string
  messages: ChatMessage[]
  /** "team:<id>" oder "model:<provider>:<model>" */
  target: string | null
  updatedAt: number
}

export type NodeStatus =
  | 'idle'
  | 'waiting'
  | 'working'
  | 'awaiting' // wartet auf Freigabe durch den Nutzer
  | 'done'
  | 'rejected'
  | 'skipped'
  | 'error'

export interface RunNodeState {
  nodeId: string
  status: NodeStatus
  task?: string
  output?: string
}

export interface RunLog {
  teamId: string
  nodes: Record<string, RunNodeState>
}

export interface ProviderStatus {
  id: ProviderId
  available: boolean // CLI installiert bzw. Key vorhanden
  connected: boolean // angemeldet bzw. Key gespeichert
  detail?: string
}

export interface ModelInfo {
  provider: ProviderId
  id: string
  name: string
  effortLevels: Effort[] // leer = kein Effort
}

export interface Settings {
  language: 'de' | 'en'
  theme: 'light' | 'dark'
  /** Arbeitsordner, in dem CLI-Agenten laufen */
  workDir: string
  /** CLI-Agenten dürfen Dateien im Arbeitsordner bearbeiten */
  allowEdits: boolean
  /** Akzentfarbe der Oberfläche */
  accent: Accent
}

export type Accent = 'orange' | 'coral' | 'blue' | 'green' | 'violet'

export interface ApprovalRequest {
  runId: string
  nodeId: string
  label: string
  content: string
}

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

export interface RunRequest {
  runId: string
  target: string
  history: ChatTurn[]
  planMode: boolean
}

export type RunEvent =
  | { type: 'node'; runId: string; state: RunNodeState }
  | { type: 'token'; runId: string; text: string }
  | { type: 'done'; runId: string; content: string; run?: RunLog; isPlan?: boolean }
  | { type: 'error'; runId: string; message: string }
  | { type: 'approval'; runId: string; request: ApprovalRequest | null }
