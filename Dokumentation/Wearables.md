# Wearable-Integration & GPS-Tracking (Issue #14)

Stand: 16.11.2026

## Was umgesetzt ist

| Bereich | Umsetzung | Code |
|---|---|---|
| FIT-Import | Eigener FIT-Decoder ohne Bibliothek: GPS, Zeit, Puls, Höhe, Strecke, Tempo, Kadenz, Temperatur, Leistung, Sportart, Kalorien, Hersteller. Prüft die CRC und versteht komprimierte Zeitstempel. | `web/src/lib/fit.ts` |
| TCX-Import | GPS, Höhe, Strecke, Puls, Kadenz, Tempo und Leistung (TPX-Erweiterung), Sportart, Gerät, Kalorien | `web/src/lib/tcx.ts` |
| GPX-Import | Jetzt auch Höhe, Kadenz, Temperatur, Tempo und Leistung aus den Garmin-Erweiterungen | `web/src/lib/gpx.ts` |
| Apple Watch | Apple-Health-Export (`export.zip`): Workout-Routen (GPX) plus Puls aus `export.xml`, nach Zeit zugeordnet | `web/src/lib/apple.ts` |
| Export | GPX (einfach), TCX, FIT (vollständige Aktivität für Garmin Connect) und JSON (internes Format) | `web/src/lib/export.ts` |
| Sprints | Liste aller Sprints mit Minute, Dauer, Strecke, Spitzentempo, stärkster Beschleunigung im Antritt und Ø-Puls | `web/src/lib/metrics.ts` |
| Höhenmeter | Summe der Anstiege (Rauschen unter 2 m wird ignoriert) | `web/src/lib/metrics.ts` |
| Speicherung | Alle Sensorwerte pro Punkt mit Original-Zeitstempel, Herkunft (Format, Datei, Gerät, Sportart, Kalorien) als Spalten | `web/src/lib/db.ts`, `supabase/schema.sql` |
| Originaldateien | Werden im privaten Storage-Bucket `originals` abgelegt, nur Trainer des Teams haben Zugriff | `supabase/schema.sql` |
| Duplikate | Gleiche Aktivität (gleicher Start und gleiche erste Position) wird erkannt, im selben Upload und gegenüber schon gespeicherten Daten. Bei Duplikaten bleibt das Format mit den meisten Daten (FIT > TCX > JSON > GPX). | `web/src/lib/import.ts`, `web/src/lib/club.ts` |
| Filter | Einheiten nach Art bzw. Sportart und Zeitraum filtern | `web/src/pages/TrainerApp.tsx` |
| Garmin-App | Connect IQ Watch-App: Start, Pause, Fortsetzen, Speichern, Verwerfen. Erkennt Sprints und Antritte auf der Uhr. | `garmin/` |
| Tests | 21 Unit-Tests: Hin- und Rückweg über alle Formate, beschädigte Dateien, fehlende Sensoren, Apple Health, Duplikate, Sprints | `web/src/lib/wearables.test.ts` |

Fehlende Sensorwerte bleiben überall `undefined` bzw. `null` und werden nie mit 0 aufgefüllt.
Punkte ohne GPS (z. B. Indoor oder Pause) werden beim Import ausgelassen. Eine Aktivität ganz ohne GPS
wird mit einer klaren Fehlermeldung abgelehnt.

**Wichtig:** Nach dem Update `supabase/schema.sql` noch einmal im Supabase SQL Editor ausführen. Das Skript
legt die neuen Spalten und den Storage-Bucket an. Ohne die Spalten schlägt das Hochladen fehl.

## Datenfluss

```
Garmin-Uhr ──(Garmin Connect App)──► Garmin Connect ──► .FIT/.GPX/.TCX exportieren ─┐
Apple Watch ──► Health-App ──► "Alle Gesundheitsdaten exportieren" (export.zip) ────┤
BackTrack Connect IQ App ──► FIT ──► Garmin Connect ────────────────────────────────┤
                                                                                     ▼
                                     BackTrack Web: Upload (FIT, TCX, GPX, JSON, ZIP)
                                       → Parser → Duplikate entfernen → Supabase
                                       → Kennzahlen, Heatmap, Sprints, Export
```

## Recherche

### Garmin Connect Developer Program (Activity API / Health API)

- Zugriff nur nach Antrag beim [Garmin Developer Program](https://developer.garmin.com/gc-developer-program/),
  gedacht für Firmen und Organisationen. Garmin prüft jeden Antrag, für private oder Schulprojekte gibt es
  meistens keine Freigabe.
- Ablauf: OAuth-Verbindung des Nutzerkontos, dann schickt Garmin neue Aktivitäten per Push oder Ping an
  einen Webhook des eigenen Servers. Über die Activity API gibt es auch die Original-FIT-Datei.
- Dafür braucht es ein Backend mit öffentlicher HTTPS-Adresse, z. B. eine Supabase Edge Function. Die
  OAuth-Schlüssel dürfen nicht im Browser liegen.
- **Entscheidung:** Für das MVP läuft der Weg über den Dateiexport. Der Parser für FIT-Dateien, den die
  API später liefert, ist schon fertig (`parseFit`). Wenn eine Freigabe kommt, fehlt nur noch die Edge
  Function, die die Datei abholt und `importFiles` bzw. die Speicherung aufruft.

### Garmin FIT SDK

- FIT ist ein binäres Format: Definitionsnachrichten beschreiben den Aufbau, Datennachrichten liefern
  die Werte. Wichtige Nachrichten sind `record` (20) für Messpunkte, `session` (18), `lap` (19),
  `activity` (34) und `file_id` (0).
- Positionen stehen in Semicircles (`grad = semicircles × 180 / 2³¹`), Zeit in Sekunden seit 31.12.1989.
- Statt des offiziellen JavaScript-SDK ist ein schlanker eigener Decoder und Encoder umgesetzt. Er läuft
  im Browser, kommt ohne Abhängigkeit aus und wird mit Tests geprüft.

### Garmin Connect IQ SDK

- Apps werden in Monkey C geschrieben. `ActivityRecording.createSession` zeichnet eine echte Garmin-Aktivität
  auf: Die Uhr schreibt GPS, Puls, Strecke, Tempo, Höhe, Kadenz, Temperatur und Kalorien selbst in die FIT-Datei.
- Mit `FitContributor` schreibt die App eigene Felder dazu, hier Sprints, Antritte, Beschleunigung und
  „im Sprint“ pro Sekunde.
- Synchronisation: Die gespeicherte Aktivität lädt die Garmin-Connect-App automatisch hoch. Direkt zu BackTrack
  ginge es mit `Communications.makeWebRequest` (über das gekoppelte Handy). Dafür braucht es aber einen
  eigenen Endpunkt mit Login, das ist der nächste Schritt.
- Bauen: siehe `garmin/README.md`. Das SDK war bei der Entwicklung nicht installiert, die App ist also
  **noch nicht kompiliert und nicht auf einer Uhr getestet**.

### Apple HealthKit / Workout Sessions / Core Location

- HealthKit gibt es nur auf dem Gerät, in einer nativen iOS- bzw. watchOS-App. Es gibt **keine Web-API**,
  eine Webseite kann also nicht direkt auf Apple-Watch-Daten zugreifen.
- Native App: `HKWorkoutSession` + `HKLiveWorkoutBuilder` zum Aufzeichnen, `HKWorkoutRouteBuilder` und
  Core Location für die GPS-Route, `HKAnchoredObjectQuery` für neue Workouts (Synchronisation).
  Pulswerte per `HKQuantityType(.heartRate)` mit Zeitstempel. Das braucht einen Mac mit Xcode und ein
  Apple-Developer-Konto.
- **Umgesetzt:** Import des Health-Exports. Er enthält `workout-routes/route_*.gpx` (GPS mit Höhe und Tempo)
  und `export.xml` mit allen Pulswerten. BackTrack ordnet jedem GPS-Punkt den nächsten Pulswert zu
  (höchstens 10 s entfernt). Die Datei `export.xml` kann mehrere hundert MB groß sein, deshalb wird sie ohne DOM
  mit einem regulären Ausdruck gelesen.

### Formate im Vergleich

| Format | GPS | Zeit | Höhe | Puls | Kadenz | Tempo | Temperatur | Leistung | Kalorien |
|---|---|---|---|---|---|---|---|---|---|
| FIT | ✓ | ✓ | ✓ (0,2 m) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| TCX | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ (Erw.) | – | ✓ (Erw.) | ✓ (Runde) |
| GPX | ✓ | ✓ | ✓ | ✓ (Erw.) | ✓ (Erw.) | ✓ (Erw.) | ✓ (Erw.) | – | – |
| JSON | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

## Offen

- Garmin Activity API (Antrag nötig) und Edge Function für den automatischen Import.
- Native iOS-App mit HealthKit für die direkte Synchronisation ohne Export.
- Direkter Upload aus der Connect-IQ-App zu BackTrack (`makeWebRequest` mit Login).
- Die Connect-IQ-App mit dem SDK bauen und auf einer echten Uhr testen.
- Eine Karte mit dem GPS-Track außerhalb des Spielfelds (die Heatmap zeigt nur das Spielfeld).
