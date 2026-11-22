import type { RoleId } from './types'

export interface RoleDef {
  id: RoleId
  icon: string
  color: string
  /** Kann Aufgaben an Kinder delegieren */
  delegates: boolean
  /** Prüft Ergebnisse anderer und kann ablehnen */
  reviews: boolean
  name: { de: string; en: string }
  description: { de: string; en: string }
  prompt: string
}

export const ROLES: RoleDef[] = [
  {
    id: 'architect',
    icon: '◆',
    color: '#D97757',
    delegates: true,
    reviews: false,
    name: { de: 'Architekt', en: 'Architect' },
    description: {
      de: 'Versteht die Aufgabe, entwirft die Lösung und zerlegt sie in Teilaufgaben.',
      en: 'Understands the task, designs the solution and breaks it into subtasks.'
    },
    prompt:
      'You are the ARCHITECT of an AI team. You understand the overall goal, design the solution and split it into clear, self-contained subtasks for your team members.'
  },
  {
    id: 'distributor',
    icon: '⇉',
    color: '#C2925B',
    delegates: true,
    reviews: false,
    name: { de: 'Verteiler', en: 'Distributor' },
    description: {
      de: 'Verteilt Teilaufgaben an die Boxen unter sich und fügt die Ergebnisse zusammen.',
      en: 'Distributes subtasks to the boxes below and merges their results.'
    },
    prompt:
      'You are a DISTRIBUTOR in an AI team. You take a task, hand fitting parts to your team members and merge their results into one coherent result.'
  },
  {
    id: 'worker',
    icon: '●',
    color: '#6A8CAF',
    delegates: false,
    reviews: false,
    name: { de: 'Arbeiter', en: 'Worker' },
    description: {
      de: 'Führt eine konkrete Teilaufgabe aus – Code, Text oder Analyse.',
      en: 'Executes a concrete subtask – code, text or analysis.'
    },
    prompt:
      'You are a WORKER in an AI team. Execute the given subtask completely and precisely. Deliver the finished result, not a description of what you would do.'
  },
  {
    id: 'tester',
    icon: '✓',
    color: '#5E9C76',
    delegates: false,
    reviews: true,
    name: { de: 'Tester', en: 'Tester' },
    description: {
      de: 'Prüft die Ergebnisse auf Fehler und schickt sie bei Problemen zurück.',
      en: 'Checks results for errors and sends them back if there are problems.'
    },
    prompt:
      'You are a TESTER in an AI team. Check the given results rigorously for errors, bugs, missing parts and wrong facts.'
  },
  {
    id: 'researcher',
    icon: '⌕',
    color: '#8E7CC3',
    delegates: false,
    reviews: false,
    name: { de: 'Rechercheur', en: 'Researcher' },
    description: {
      de: 'Sammelt Informationen und Fakten für die anderen.',
      en: 'Collects information and facts for the others.'
    },
    prompt:
      'You are a RESEARCHER in an AI team. Collect the relevant information, facts and options for the given question and present them clearly.'
  },
  {
    id: 'reviewer',
    icon: '☆',
    color: '#B8860B',
    delegates: false,
    reviews: true,
    name: { de: 'Reviewer', en: 'Reviewer' },
    description: {
      de: 'Bewertet Qualität und Stil und gibt Verbesserungsvorschläge.',
      en: 'Rates quality and style and suggests improvements.'
    },
    prompt:
      'You are a REVIEWER in an AI team. Judge the quality, clarity and style of the given results and give concrete suggestions for improvement.'
  },
  {
    id: 'summarizer',
    icon: '≡',
    color: '#7A7A7A',
    delegates: false,
    reviews: false,
    name: { de: 'Zusammenfasser', en: 'Summarizer' },
    description: {
      de: 'Formt die Ergebnisse zu einer sauberen Endantwort.',
      en: 'Turns the results into a clean final answer.'
    },
    prompt:
      'You are a SUMMARIZER in an AI team. Turn the given material into one clean, well structured final answer for the user.'
  }
]

export const ROLE_MAP: Record<RoleId, RoleDef> = Object.fromEntries(
  ROLES.map((r) => [r.id, r])
) as Record<RoleId, RoleDef>
