import type { FlowId, NodeKind, RoleId } from './types'
import { ROLE_MAP } from './roles'

export interface FlowDef {
  id: FlowId
  icon: string
  color: string
  /** Braucht ein KI-Modell (zum Beurteilen) */
  needsModel: boolean
  name: { de: string; en: string }
  description: { de: string; en: string }
}

export const FLOWS: FlowDef[] = [
  {
    id: 'wait',
    icon: '⧗',
    color: '#8A8580',
    needsModel: false,
    name: { de: 'Warten', en: 'Wait' },
    description: {
      de: 'Wartet, bis alle Eingänge fertig sind, und gibt die Ergebnisse gebündelt weiter – optional nach einer Pause.',
      en: 'Waits until all inputs are finished and passes the results on as one bundle – optionally after a pause.'
    }
  },
  {
    id: 'approval',
    icon: '✋',
    color: '#C08A2E',
    needsModel: false,
    name: { de: 'Freigabe', en: 'Approval' },
    description: {
      de: 'Hält den Ablauf an und zeigt dir die Ergebnisse. Erst wenn du freigibst, geht es weiter.',
      en: 'Pauses the run and shows you the results. It only continues once you approve.'
    }
  },
  {
    id: 'loop',
    icon: '↻',
    color: '#5B8FA8',
    needsModel: true,
    name: { de: 'Schleife', en: 'Loop' },
    description: {
      de: 'Prüft die Eingänge gegen eine Bedingung und lässt die vorherigen Boxen nachbessern, bis sie erfüllt ist.',
      en: 'Checks the inputs against a condition and lets the previous boxes improve until it is met.'
    }
  },
  {
    id: 'switch',
    icon: '⑂',
    color: '#9A6FB0',
    needsModel: true,
    name: { de: 'Weiche', en: 'Switch' },
    description: {
      de: 'Entscheidet anhand des Inhalts, an welche der folgenden Boxen das Ergebnis weitergeht.',
      en: 'Decides based on the content which of the following boxes receive the result.'
    }
  }
]

export const FLOW_MAP: Record<FlowId, FlowDef> = Object.fromEntries(FLOWS.map((f) => [f.id, f])) as Record<
  FlowId,
  FlowDef
>

export function isFlow(kind: NodeKind): kind is FlowId {
  return kind in FLOW_MAP
}

export function isRole(kind: NodeKind): kind is RoleId {
  return kind in ROLE_MAP
}

/** Darstellung (Icon, Farbe, Name, Beschreibung) für Rollen und Ablauf-Boxen gemeinsam */
export function kindInfo(kind: NodeKind): FlowDef | (typeof ROLE_MAP)[RoleId] {
  return isFlow(kind) ? FLOW_MAP[kind] : ROLE_MAP[kind]
}

export function needsModel(kind: NodeKind): boolean {
  return isFlow(kind) ? FLOW_MAP[kind].needsModel : true
}
