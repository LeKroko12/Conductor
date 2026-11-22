import { APP_NAME } from '@shared/constants'

export interface PolicySection {
  title: string
  body: string[]
}

export interface PolicyDoc {
  title: string
  intro: string
  sections: PolicySection[]
}

export const PROVIDER_POLICY_LINKS = [
  { name: 'Anthropic (Claude)', terms: 'https://www.anthropic.com/legal/consumer-terms', privacy: 'https://www.anthropic.com/legal/privacy' },
  { name: 'OpenAI (ChatGPT)', terms: 'https://openai.com/policies/terms-of-use', privacy: 'https://openai.com/policies/privacy-policy' },
  { name: 'Google (Gemini / Antigravity)', terms: 'https://policies.google.com/terms', privacy: 'https://policies.google.com/privacy' }
]

const de: { usage: PolicyDoc; privacy: PolicyDoc; note: string; providers: string; terms: string; privacyLink: string } = {
  usage: {
    title: 'Nutzungsrichtlinien',
    intro: `${APP_NAME} verbindet deine eigenen KI-Accounts und lässt mehrere KI-Agenten gemeinsam an Aufgaben arbeiten. Mit der Nutzung akzeptierst du die folgenden Punkte.`,
    sections: [
      {
        title: 'Deine Accounts, deine Verantwortung',
        body: [
          'Die App nutzt ausschließlich die Accounts, mit denen du dich selbst anmeldest (Abo über die jeweilige CLI oder eigener API-Key).',
          'Für jeden Anbieter gelten zusätzlich dessen eigene Nutzungsbedingungen und Richtlinien. Du bist dafür verantwortlich, sie einzuhalten – auch dann, wenn mehrere Agenten automatisch zusammenarbeiten.',
          'Kosten, Nutzungslimits und Sperren durch einen Anbieter liegen in deinem Account und werden von der App nicht übernommen.'
        ]
      },
      {
        title: 'Erlaubte Nutzung',
        body: [
          'Nutze die App nicht für rechtswidrige, schädliche oder täuschende Zwecke, z. B. Schadsoftware, Betrug, Belästigung oder das Verletzen von Urheberrechten.',
          'Umgehe keine Schutzmechanismen oder Limits der Anbieter, etwa durch massenhafte, automatisierte Anfragen.'
        ]
      },
      {
        title: 'Ergebnisse prüfen',
        body: [
          'KI-Antworten können falsch, unvollständig oder veraltet sein – auch wenn ein Tester- oder Reviewer-Agent sie geprüft hat.',
          'Prüfe wichtige Ergebnisse selbst, besonders bei Code, rechtlichen, medizinischen oder finanziellen Themen.'
        ]
      },
      {
        title: 'Dateizugriff der Agenten',
        body: [
          'Abo-Agenten (CLIs) arbeiten in dem Arbeitsordner, den du in den Einstellungen festlegst.',
          'Nur wenn du „Agenten dürfen Dateien im Arbeitsordner bearbeiten“ einschaltest, dürfen sie dort Dateien anlegen oder ändern. Lege wichtige Daten nicht ungesichert in diesen Ordner.'
        ]
      },
      {
        title: 'Keine Gewähr',
        body: [
          'Die App wird ohne Gewähr bereitgestellt. Für Schäden durch KI-Ergebnisse, Datenverlust im Arbeitsordner oder Ausfälle der Anbieter wird keine Haftung übernommen, soweit gesetzlich zulässig.'
        ]
      }
    ]
  },
  privacy: {
    title: 'Datenschutzrichtlinie',
    intro: 'Kurz gesagt: Deine Daten bleiben auf deinem PC – außer dem, was zur Beantwortung an den jeweiligen KI-Anbieter gesendet werden muss.',
    sections: [
      {
        title: 'Was lokal gespeichert wird',
        body: [
          'Chats, Teams und Einstellungen werden als Dateien in deinem Benutzerprofil gespeichert (Windows: %APPDATA%\\' + APP_NAME + ').',
          'API-Keys werden mit der Windows-Verschlüsselung (DPAPI) gespeichert und sind nur mit deinem Windows-Konto lesbar.',
          'Die Abo-Anmeldungen verwalten die jeweiligen CLIs selbst (Claude Code, Codex, Antigravity); die App speichert dafür keine Passwörter.'
        ]
      },
      {
        title: 'Was an KI-Anbieter gesendet wird',
        body: [
          'Deine Nachrichten, der bisherige Chatverlauf und die Zwischenergebnisse der Agenten werden an den Anbieter des jeweils gewählten Modells gesendet (Anthropic, OpenAI oder Google).',
          'Bei Teams mit Modellen verschiedener Anbieter erhält jeder Anbieter die Teile, die seine Box verarbeitet – also auch Ergebnisse anderer Agenten.',
          'Wie die Anbieter diese Daten speichern und nutzen, regeln deren eigene Datenschutzrichtlinien (siehe Links unten).'
        ]
      },
      {
        title: 'Keine Telemetrie',
        body: [
          'Die App selbst sendet keine Nutzungsdaten, Analysen oder Absturzberichte an Dritte und enthält keine Werbung oder Tracker.'
        ]
      },
      {
        title: 'Löschen',
        body: [
          'Chats löschst du in der Seitenleiste, Teams in der Team-Übersicht, API-Keys und Abo-Anmeldungen unter „Accounts“.',
          'Beim Deinstallieren kannst du zusätzlich den Ordner %APPDATA%\\' + APP_NAME + ' löschen, um alle lokalen Daten zu entfernen.'
        ]
      }
    ]
  },
  note: 'Diese Richtlinien sind eine Vorlage und keine Rechtsberatung. Lass sie vor einer Veröffentlichung der App prüfen.',
  providers: 'Richtlinien der KI-Anbieter',
  terms: 'Nutzungsbedingungen',
  privacyLink: 'Datenschutz'
}

const en: typeof de = {
  usage: {
    title: 'Terms of use',
    intro: `${APP_NAME} connects your own AI accounts and lets several AI agents work on tasks together. By using it you accept the following points.`,
    sections: [
      {
        title: 'Your accounts, your responsibility',
        body: [
          'The app only uses the accounts you sign in with yourself (subscription via the respective CLI or your own API key).',
          "Each provider's own terms and policies apply in addition. You are responsible for following them – also when several agents work together automatically.",
          "Costs, usage limits and suspensions by a provider apply to your account and are not covered by the app."
        ]
      },
      {
        title: 'Allowed use',
        body: [
          'Do not use the app for unlawful, harmful or deceptive purposes, e.g. malware, fraud, harassment or copyright infringement.',
          "Do not circumvent providers' safeguards or limits, for example through mass automated requests."
        ]
      },
      {
        title: 'Check the results',
        body: [
          'AI answers can be wrong, incomplete or outdated – even if a tester or reviewer agent checked them.',
          'Check important results yourself, especially for code, legal, medical or financial topics.'
        ]
      },
      {
        title: 'File access of agents',
        body: [
          'Subscription agents (CLIs) work in the working folder you set in the settings.',
          'Only if you enable “Agents may edit files in the working folder” may they create or change files there. Do not keep important data unbacked-up in that folder.'
        ]
      },
      {
        title: 'No warranty',
        body: [
          'The app is provided without warranty. To the extent permitted by law, no liability is accepted for damage caused by AI results, data loss in the working folder or provider outages.'
        ]
      }
    ]
  },
  privacy: {
    title: 'Privacy policy',
    intro: 'In short: your data stays on your PC – except what has to be sent to the respective AI provider to get an answer.',
    sections: [
      {
        title: 'What is stored locally',
        body: [
          'Chats, teams and settings are stored as files in your user profile (Windows: %APPDATA%\\' + APP_NAME + ').',
          'API keys are stored with Windows encryption (DPAPI) and can only be read with your Windows account.',
          'Subscription sign-ins are managed by the CLIs themselves (Claude Code, Codex, Antigravity); the app does not store any passwords for them.'
        ]
      },
      {
        title: 'What is sent to AI providers',
        body: [
          "Your messages, the chat history so far and the agents' intermediate results are sent to the provider of the chosen model (Anthropic, OpenAI or Google).",
          'In teams with models from different providers, each provider receives the parts its box processes – including results of other agents.',
          'How providers store and use this data is governed by their own privacy policies (see links below).'
        ]
      },
      {
        title: 'No telemetry',
        body: ['The app itself sends no usage data, analytics or crash reports to third parties and contains no ads or trackers.']
      },
      {
        title: 'Deletion',
        body: [
          'Delete chats in the sidebar, teams in the team overview, API keys and subscription sign-ins under “Accounts”.',
          'When uninstalling you can also delete the folder %APPDATA%\\' + APP_NAME + ' to remove all local data.'
        ]
      }
    ]
  },
  note: 'These policies are a template and not legal advice. Have them reviewed before publishing the app.',
  providers: 'AI provider policies',
  terms: 'Terms',
  privacyLink: 'Privacy'
}

export const POLICIES = { de, en }
