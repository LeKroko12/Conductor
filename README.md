# Conductor

Desktop-App für Windows, die mehrere KI-Accounts verbindet und daraus **KI-Teams** baut.

- **Accounts:** Claude, ChatGPT und Gemini – per Abo (über die installierten CLIs Claude Code, Codex, Antigravity) oder per API-Key.
- **Team-Editor:** Rollen-Boxen (Architekt, Verteiler, Arbeiter, Tester, Rechercheur, Reviewer, Zusammenfasser) und Ablauf-Boxen (Warten, Freigabe, Schleife, Weiche) frei verbinden – jede Box kann mehrere Eingänge und Ausgänge haben. Pro Box Modell und Effort-Level wählen.
- **Chat:** Ein einzelnes Modell oder ein Team wählen. Im **Plan-Modus** arbeitet nur die oberste Box und erstellt einen Plan, der sich danach mit einem Klick ausführen lässt.

## Entwicklung

```bash
npm install
npm run dev        # App mit Hot-Reload starten
npm test           # Tests (Orchestrator, Baum-Prüfung)
npm run typecheck
npm run build:win  # Installer → dist/Conductor Setup x.y.z.exe
```

Den App-Namen änderst du: `src/shared/constants.ts` (plus `productName` in `package.json` / `electron-builder.yml`).

## Aufbau

| Ordner | Inhalt |
|---|---|
| `src/shared` | Typen, Rollen, Modelllisten, Baum-Prüfung |
| `src/main/providers` | Anbindung der CLIs und APIs |
| `src/main/orchestrator` | Ablauf eines Team-Laufs und Plan-Modus |
| `src/renderer` | Oberfläche (React, Tailwind, React Flow) |
