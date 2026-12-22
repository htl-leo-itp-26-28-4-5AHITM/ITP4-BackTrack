# BackTrack Tracker – Hardware

Alles zur Hardware liegt in `Dokumentation/`: die Blender-Datei und die Zeichnung direkt dort, alles andere in `Dokumentation/Hardware/`.

Stand: 09.12.2026. Alle Preise wurden am 09.12.2026 auf AliExpress (Österreich, inkl. MwSt.) abgelesen.

## Teileliste (ein Tracker, alles von AliExpress)

| Bauteil | Modell | Preis | Lieferung laut Shop | AliExpress-Artikel |
|---|---|---|---|---|
| Main-Platine | ESP32-C3 SuperMini (TENSTAR) | 3,70 € | 19.–25.12. | [1005005967641936](https://de.aliexpress.com/item/1005005967641936.html) |
| GPS | ATGM336H GPS+BDS, Variante „Module add antenna“ | 5,83 € | 19.–25.12. | [1005009516593400](https://de.aliexpress.com/item/1005009516593400.html) |
| IMU | GY-521 MPU-6050, 1PCS | 2,63 € | 19.–25.12. | [1005010602044047](https://de.aliexpress.com/item/1005010602044047.html) |
| Puls (optisch) | GY-MAX30102 (GY-30102), 14,2 × 14,1 mm | 2,51 € | 19.–25.12. | [1005006202823989](https://de.aliexpress.com/item/1005006202823989.html) |
| Lademodul | TP4056 USB-C mit Schutz (DW01 + 8205A), 1PCS | 1,01 € | 19.–25.12. | [1005012104722935](https://de.aliexpress.com/item/1005012104722935.html) |
| Schalter | Schiebeschalter SS12D00, 20er-Pack (ca. 0,10 €/Stk) | 2,06 € | 19.–25.12. | [1005010025778435](https://de.aliexpress.com/item/1005010025778435.html) |
| Akku | LiPo 3,7 V 1000 mAh 523450 (5,2 × 34 × 50 mm), PH2.0 | 5,99 € + 1,48 € Versand | 26.12.–01.01. | [1005004375261361](https://de.aliexpress.com/item/1005004375261361.html) |
| Kleinteile | Diode 1N5817 oder SS14, 2 × 100 kΩ, Litzen, Filament | ca. 2 € | – | Schule / lokal |
| **Summe** | | **ca. 27 € inkl. Versand** | | |

Die ersten sechs Teile sind „Choice“-Artikel. Sie kommen zusammen in einem Paket, ab 10 € Bestellwert ohne Versandkosten (hier 17,74 €).
Der Akku ist kein Choice-Artikel und kommt in einem eigenen Paket für 1,48 €.

Sparen bei mehreren Trackern: GY-521 im 5er-Pack 9,07 €, MAX30102 im 5er-Pack 9,31 €, TP4056 im 5er-Pack 2,13 €, Akku im 2er-Pack 8,72 €.

## Warum diese Teile zusammenpassen

| Anforderung (Projektantrag) | Lösung |
|---|---|
| GPS mit 10 Hz | ATGM336H (AT6558) kann bis 10 Hz: `$PCAS01,5` (115200 Baud), dann `$PCAS02,100` (10 Hz), mit `$PCAS03` nur RMC + GGA ausgeben |
| IMU für Antritte und Abstopper | MPU-6050 über I²C, ±16 g, bis 1 kHz |
| Puls | MAX30102 über I²C, liegt im Gehäuse auf der Hautseite |
| Akku min. 120 min | Verbrauch ca. 60–80 mA (ESP ohne WLAN, GPS 10 Hz ~25 mA). 1000 mAh reichen damit für ca. 10–12 h |
| Übertragung nach dem Training | WLAN (oder Bluetooth) des ESP32-C3. Speicher: 4 MB Flash, LittleFS mit eigener Partitionstabelle (ca. 1,2 MB App / 2,5 MB Daten). 2 h × 10 Hz × ~16 Byte ≈ 1,2 MB |
| Busadressen | MPU-6050 0x68, MAX30102 0x57: kein Konflikt am gemeinsamen I²C-Bus |
| Spannungen | Alle Sensoren laufen an 3,3 V vom ESP-Regler. Das GPS soll laut Käuferbewertungen mit geregelten 3,3 V versorgt werden |

## Verdrahtung

Der Schaltplan liegt unter `Dokumentation/BackTrack_Schaltplan.pdf` (als Bild: `BackTrack_Schaltplan.png`). `schaltplan_erzeugen.py` zeichnet ihn neu.

| Von | Nach | Farbe im Modell |
|---|---|---|
| Akku + / – | TP4056 B+ / B– | rot / schwarz |
| TP4056 OUT+ | Schalter (Mitte) | rot |
| Schalter (Seite) | Diode 1N5817/SS14 (Ring zum ESP) → ESP 5V | rot |
| TP4056 OUT– | ESP GND | schwarz |
| ESP 3V3 | GPS VCC, GY-521 VCC, MAX30102 VIN | orange |
| ESP GND | GPS GND, GY-521 GND, MAX30102 GND | schwarz |
| ESP GPIO6 (SDA) | GY-521 SDA, MAX30102 SDA | blau |
| ESP GPIO7 (SCL) | GY-521 SCL, MAX30102 SCL | gelb |
| GPS TX | ESP GPIO20 (RX) | grün |
| GPS RX | ESP GPIO21 (TX) | weiß |
| Schalter (Seite) → 100 kΩ → GPIO3 → 100 kΩ → GND | Akkuspannung messen | lila |
| MAX30102 INT → GPIO4, GY-521 INT → GPIO5 | optional | grau |

Wichtig:

- **Die Diode ist Pflicht.** Beim SuperMini hängt der 5V-Pin direkt am USB-C. Ohne Diode drückt das USB-Kabel 5 V in den Akkuausgang.
- **Die Last nur an OUT+/OUT–** des TP4056 anschließen, nie an B+/B–. Sonst greift der Tiefentladeschutz nicht.
- Die Pinbeschriftung auf GPS- und Ladeplatine vor dem Löten prüfen. Die Reihenfolge kann je nach Charge abweichen.
- GPIO2, GPIO8 und GPIO9 sind Boot-Pins des ESP32-C3. Deshalb liegt I²C auf GPIO6/7.

## Gehäuse

- Außenmaße 63 × 43 × 16,8 mm, mit Laschen 63 × 58 mm. Die Laschen nehmen einen Gurt bis 25 mm auf (Schlitz 27 × 4 mm).
- Unterseite (Rücken): Die Pulsfläche (20 × 20 mm) steht 1,5 mm vor, damit der Sensor an die Haut drückt. Dazu kommen vier Füße gleicher Höhe, damit das Gehäuse gerade aufliegt. Das Fenster hat 6,4 × 4 mm.
- **Untere Ebene:** Lader und ESP32 liegen hinten, ihre USB-C-Buchsen gehen links und rechts durch die Wand. GPS, Pulssensor und IMU liegen vorne. Dazwischen verläuft ein Kabelkanal.
- **Obere Ebene:** Der Zwischenboden (eigenes Druckteil, liegt auf Säulen und Randleisten) trägt den flachen 1000-mAh-Akku in einem Rahmen und den Schiebeschalter (rechte Wand).
- Die GPS-Antenne klebt mit doppelseitigem Klebeband im Deckel (rechts neben dem Akku) und zeigt nach außen zum Himmel.
- Oben im Deckel ist das BackTrack-Logo (BACK / Linie / TRACK) eingraviert: 48 × 19,5 mm, 0,6 mm tief. Die Konturen stehen in `cad/backtrack_logo_mm.json`.
- Der Deckel rastet mit einem Rand und Rastnasen ein. Zum Öffnen dient die Griffmulde an der Vorderseite.
- Druck: PETG, 0,2 mm Schichthöhe, Deckel mit der Oberseite nach unten. STL-Dateien liegen in `Dokumentation/Hardware/stl/`.

## CAD (Fusion 360)

Die STEP-Dateien liegen in `Dokumentation/Hardware/cad/`. `BackTrack_Gehaeuse_komplett.step` enthält alle drei Teile in Einbaulage. Die Einzeldateien sind `Gehaeuse_Unterteil.step`, `Gehaeuse_Deckel.step` und `Zwischenboden.step`. Es sind echte Volumenkörper, Fusion 360 kann sie direkt bearbeiten (Datei → Öffnen → Von meinem Computer öffnen). `backtrack_case_cad.py` (CadQuery) erzeugt die STEP-Dateien neu.

Die bemaßte Zeichnung liegt unter `Dokumentation/BackTrack_Gehaeuse_Zeichnung.pdf`.

## Blender

Die Datei liegt unter `Dokumentation/BackTrack_Tracker.blend` (Blender 5.2, Einheit mm). Das Objekt **STEUERUNG** hat zwei Regler: `deckel_offen` und `explosion`. Sie stehen unter N-Panel → Item → Properties oder unter Objekteigenschaften → Custom Properties. Alternativ auf Play drücken: Frame 1–40 öffnet den Deckel, Frame 60–110 zieht die Teile auseinander.

`backtrack_blender_build.py` baut die ganze Szene neu. Alle Maße stehen oben in `DIM` und `POS`. Nach dem Nachmessen dort ändern und das Skript im Scripting-Tab ausführen.

**Nachmessen, sobald die Teile da sind:** Die Maße der GPS-Antenne sind geschätzt (22 × 7 × 3,6 mm). Der Shop gibt sie nicht an. Alle anderen Maße stammen aus Datenblättern oder Shopzeichnungen.

**WLAN-Hinweis:** Der Akku liegt über dem ESP32. Für den Upload nach dem Training den Tracker nah an den Router oder Hotspot legen.
