# Whipcap

![Deine Esc-Taste ist ausgebrochen](site/assets/og.png)

**Your Esc key has escaped.** A tiny desktop companion for the Claude desktop app on Windows: clap, and a stickman
gets your runaway key back to work. [Download the latest release](../../releases/latest). The rest of this page is
in German; the app itself speaks English and German. An independent project, not made or endorsed by Anthropic.

Schwebendes Overlay für die Claude Desktop App: Klatschen, und das Strichmännchen treibt die kleine Taste
mit Beinen an. Unabhängiges Projekt, nicht von Anthropic.

**Installieren:** [`Whipcap-Setup.exe` herunterladen](../../releases/latest) und ausführen (nur für dein Benutzerkonto, ohne Adminrechte). Windows warnt dabei,
weil die Datei noch nicht signiert ist. Beim ersten Start fragt ein Fenster, ob Whipcap Klatschen erkennen,
mit Windows starten und auf Claude Code reagieren soll. Alles ist zunächst aus.

**Deinstallieren:** über Windows-Einstellungen → Apps. Hooks und Statusdateien werden mit entfernt.

**Aus dem Quellordner:** `npm install`, dann Doppelklick auf `start-overlay.vbs` (oder `npm start`).
Die Sprache folgt Windows (Deutsch, sonst Englisch).

## Bedienung

Das Overlay hängt am Fenster der Claude Desktop App: Taste links unten, Männchen rechts unten.
Es bewegt sich mit dem Fenster mit und verschwindet, wenn Claude minimiert oder geschlossen ist.
Außerhalb der Figuren gehen alle Klicks direkt an Claude. Die Claude-App selbst wird nicht verändert.

- **Nur im Chat:** Die Figuren stehen neben dem Eingabefeld und verschwinden auf Seiten ohne Eingabefeld.
- **Figur verschieben:** mit der Maus ziehen (die Position wird gespeichert).
- **Streicheln:** mit der Maus mehrmals über dem Maskottchen hin- und herfahren.
- **Doppelklatschen:** zweimal schnell hintereinander gibt den Doppelknall mit Salto.
- **Frechheit:** ab 8 Hieben am Tag trägt es einen Helm, ab 15 weicht es manchmal aus, ab 25 schnappt es die Peitsche.
- **Keks:** das Gegenstück zur Peitsche. Danach hat das Maskottchen eine Minute gute Laune (bis zum nächsten Treffer).
- **Einschlafen:** nach 5 Minuten ohne Klatschen, Klicks und Claude schläft es ein und das Männchen setzt sich.
  Das erste Klatschen weckt nur.
- **Weihnachten:** im Dezember tragen beide Mützen und es schneit ein wenig.
- **Steuerleiste:** erscheint, wenn die Maus über dem Männchen ist.

| Element | Wirkung |
|---|---|
| Mikrofon | An/Aus |
| Slider | Empfindlichkeit; darunter Live-Pegel, die weiße Marke ist die Lautstärke-Schwelle |
| Zielscheibe | Einmessen: 3× klatschen, die Empfindlichkeit stellt sich ein |
| Test-Peitsche | Hieb ohne Klatschen |
| Zahl | Hiebe heute |
| Keks | Belohnung werfen |
| Balken | Statistik: Hiebe, Kekse und fertige Claude-Aufgaben, heute und in den letzten 7 Tagen |
| Lautsprecher | Sound an/aus |
| Schloss | Auch die Figuren werden durchklickbar (zurück: Schloss oder `Strg+Alt+W`) |
| ✕ | Schließen; kommt wieder, wenn du Claude neu öffnest |

Das Tray-Symbol bietet Ausblenden, Position zurücksetzen, Autostart an/aus, die Verbindung zu Claude Code,
die Einrichtung und Beenden.

**Autostart:** Das Overlay startet mit Windows, bleibt unsichtbar und erscheint, sobald Claude offen ist.
Ohne sichtbares Claude-Fenster ist das Mikrofon aus. Abschalten: Haken im Tray-Menü entfernen.

Mikrofon blockiert? Windows-Einstellungen → Datenschutz und Sicherheit → Mikrofon → „Desktop-Apps den Zugriff erlauben“.
Das Mikrofonsignal wird nur lokal ausgewertet, nichts wird aufgezeichnet oder gesendet.

## Reaktionen auf Claude

Mit „Mit Claude Code verbinden“ (Einrichtung oder Tray) trägt Whipcap nach Rückfrage Hooks in
`~/.claude/settings.json` ein, vorher wird `settings.json.whipcap-backup` angelegt. Die Hooks rufen `hook.js` auf. Gespeichert wird je Sitzung nur der Zustand,
der Name des Projektordners, die Art der Tätigkeit und Zeitpunkte (`~/.whipcap/state/`), keine Inhalte.

| Claude | Maskottchen |
|---|---|
| liest oder sucht | setzt die Brille auf |
| ändert Dateien | tippt |
| führt einen Befehl aus | schaut dem Zahnrad zu |
| ein Werkzeug schlägt fehl | schlägt die Hand vors Gesicht |
| wartet auf dich | winkt: „<Projekt> braucht dein OK!“ |
| ist fertig | jubelt mit Pling: „<Projekt> ist fertig!“ |

Ab 30 Sekunden läuft links daneben eine Stoppuhr mit.
Abschalten: Tray → „Verbindung zu Claude Code trennen“.

## Tests

- `npm test`: Klatsch-Erkennung mit synthetischen Signalen, Claude-Status, Statistik, Verbindung und Texte
- `npm run smoke`: startet die App, löst Hiebe aus, speichert Screenshots in `test/shots/`
- `npm run smoke:mic`: Erkennung durch die echte Audiokette (WAV-Datei als Mikrofon)
- `npm run smoke:setup`: erster Start mit Willkommensfenster, gegen Wegwerf-Ordner
- `npm run dist`: baut `dist/Whipcap-Setup.exe` und ein ZIP; danach prüft `npm run smoke:dist` die gepackte App
- `npm run site:preview`: baut die Website und zeigt sie unter http://localhost:4173 (Impressum in `site/config.js`)

Beide `smoke`-Läufe öffnen kurz das Overlay. Läuft es schon, vorher beenden.
Beide brauchen ein sichtbares Claude-Fenster. Das Anheften funktioniert nur unter Windows.

## Veröffentlichen

Ein Versions-Tag (`v1.0.1`, passend zu `version` in `package.json`) startet auf GitHub den Bau von Installer und ZIP,
legt das Release mit Prüfsummen an und veröffentlicht die Website neu.

## Lizenz

MIT, siehe [LICENSE](LICENSE). Die Schriften der Website (Anybody, Atkinson Hyperlegible Next) stehen unter der
SIL Open Font License.
