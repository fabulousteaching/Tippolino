# Tippolino

Persönliche Fussball-Statistik zum Tippen, mit Live-Resultaten.

Man wählt einen Tag oder ein Wochenende und eine Liga, öffnet ein Spiel und vergleicht beide Teams: Tabellenplatz, Tore zu Hause und auswärts, die letzten 5 oder 10 Spiele, direkte Duelle, Sperren. Laufende Spiele zeigen Spielminute, Stand und Torschützen und werden alle 30 Sekunden nachgeführt.

Die Seite läuft über GitHub Pages: <https://fabulousteaching.github.io/Tippolino/>

## Auf den iPhone-Home-Bildschirm

1. Die Seite in Safari öffnen.
2. Auf «Teilen» tippen, dann «Zum Home-Bildschirm».
3. Den Schalter «Als Web-App öffnen» eingeschaltet lassen: so öffnet Tippolino ohne Safari-Leisten.
4. Auf «Hinzufügen» tippen.

## Woher die Daten kommen

- **Spielpläne, Resultate, Tabellen, Torschützen, Karten:** ESPN für 14 Ligen, TheSportsDB für die Schweizer Super League. Ein Ablauf auf GitHub (`.github/workflows/update.yml`) holt sie nach Plan jede Stunde und liefert die Seite neu aus. GitHub startet geplante Läufe oft verspätet und lässt einzelne aus; in der Praxis sind es mehrere pro Tag.
- **Live-Resultate:** Die Seite fragt, solange sie offen ist, alle 30 Sekunden direkt bei ESPN nach. Für die Schweizer Super League gibt es keine Live-Quelle; ihre Resultate kommen mit dem nächsten Ablauf.
- **Vereinswappen:** werden direkt vom Bildserver von ESPN geladen und liegen nicht in diesem Repository.

Der Ablauf lässt sich unter «Actions» → «Tippolino aktualisieren» → «Run workflow» auch von Hand starten.

## Aufbau

- `main`: das Programm (`index.html`, `app.js`, `stats.js`, `styles.css`) und die Hilfsskripte unter `tools/`
- `gh-pages`: die ausgelieferte Seite samt Daten (`data/`) und Wappenliste (`logos/index.json`); wird bei jedem Ablauf neu geschrieben

Lokal ausprobieren:

```bash
node tools/update-data.mjs data
```

```bash
INDEX_ONLY=1 node tools/update-logos.mjs data logos
```

```bash
python3 -m http.server 8000
```

Danach <http://localhost:8000/> öffnen.
