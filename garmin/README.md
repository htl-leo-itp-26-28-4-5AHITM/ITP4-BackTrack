# BackTrack Connect IQ App

Watch-App für Garmin-Uhren: Training oder Spiel direkt auf der Uhr starten, pausieren und speichern.

- **START/ENTER**: Aufzeichnung starten, pausieren oder fortsetzen
- **BACK** (in der Pause): Menü mit Fortsetzen, Speichern und Verwerfen. Während der Aufzeichnung ignoriert die App BACK.
- GPS: Oben steht „Warte auf GPS“ (gelb) bzw. „GPS bereit“ (grün). Ohne GPS fragt die App vor dem Start nach, weil BackTrack Aufzeichnungen ohne Positionen nicht auswerten kann. Draußen dauert der Fix meist unter einer Minute.
- Anzeige: Zeit, Strecke, Puls, Tempo und Anzahl der Sprints. Bei jedem Sprint vibriert die Uhr kurz.

Die Uhr schreibt eine normale FIT-Aktivität (Sportart Fußball) mit GPS, Puls, Strecke, Tempo, Höhe, Kadenz,
Temperatur und Kalorien. Dazu kommen eigene Felder: `sprint_count` und `acceleration_count` pro Session,
`in_sprint` und `acceleration` pro Sekunde. Die Sprint-Schwelle liegt bei 18 km/h, ein Antritt zählt ab
2 m/s², wie in `web/src/lib/metrics.ts`.

Synchronisation: Garmin Connect lädt die Aktivität automatisch hoch. Danach in Garmin Connect
„Original exportieren“ (FIT) wählen und die Datei in BackTrack hochladen.

## Bauen

1. [Connect IQ SDK](https://developer.garmin.com/connect-iq/sdk/) und die VS-Code-Erweiterung „Monkey C“ installieren
2. Entwicklerschlüssel anlegen: `Monkey C: Generate a Developer Key`
3. Im Ordner `garmin/`: `Monkey C: Run` und im Simulator eine Uhr wählen (z. B. fr265).
   GPS lässt sich im Simulator über *Simulation → Activity Data* abspielen.
4. Auf die Uhr: `Monkey C: Build for Device`, dann die `.prg` per USB nach `GARMIN/APPS` kopieren

Baut mit SDK 9.3.0 und ist auf einer Forerunner 570 (47 mm, `fr57047mm`) installiert. Per Skript: `.\build.ps1 install` (bauen + auf die Uhr kopieren), `.\build.ps1 pull` (FIT-Dateien von der Uhr holen).
