import type { Track } from '../types';

// Apple Watch: HealthKit ist nur aus einer nativen iOS-App erreichbar. Ohne eigene App geht der Weg über
// den Health-Export (Health-App → Profil → "Alle Gesundheitsdaten exportieren" → export.zip):
//   apple_health_export/workout-routes/route_*.gpx  GPS-Strecken der Workouts (mit Höhe und Tempo)
//   apple_health_export/export.xml                  alle Messwerte, u. a. Herzfrequenz mit Zeitstempel
// Die GPX-Routen liest der normale GPX-Import, hier wird der Puls aus export.xml dazugemischt.

export interface HrSample {
  time: number;
  bpm: number;
}

// "2026-05-01 18:03:12 +0200" → Unix ms
export function parseAppleDate(s: string): number {
  const m = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) ([+-])(\d{2})(\d{2})$/.exec(s.trim());
  return m ? Date.parse(`${m[1]}T${m[2]}${m[3]}${m[4]}:${m[5]}`) : Date.parse(s);
}

/**
 * Liest die Herzfrequenz-Einträge aus export.xml. Die Datei kann sehr groß werden, deshalb ohne DOM,
 * nur mit einem regulären Ausdruck über die <Record>-Zeilen.
 */
export function parseAppleHeartRate(xml: string): HrSample[] {
  const samples: HrSample[] = [];
  const record = /<Record\b[^>]*type="HKQuantityTypeIdentifierHeartRate"[^>]*>/g;
  for (const match of xml.matchAll(record)) {
    const tag = match[0];
    const date = /startDate="([^"]+)"/.exec(tag)?.[1];
    const value = Number(/value="([^"]+)"/.exec(tag)?.[1]);
    if (!date || !Number.isFinite(value)) continue;
    const time = parseAppleDate(date);
    if (Number.isFinite(time)) samples.push({ time, bpm: value });
  }
  return samples.sort((a, b) => a.time - b.time);
}

/**
 * Ordnet jedem GPS-Punkt ohne Puls den zeitlich nächsten Pulswert zu, wenn er höchstens maxGapMs entfernt ist.
 * Die Apple Watch misst während Workouts etwa alle 5 s, deshalb Standard 10 s.
 */
export function mergeHeartRate(track: Track, samples: HrSample[], maxGapMs = 10_000): Track {
  if (!samples.length) return track;
  let j = 0;
  const points = track.points.map((p) => {
    if (p.hr !== undefined) return p;
    while (j + 1 < samples.length && samples[j + 1].time <= p.time) j++;
    const candidates = [samples[j], samples[j + 1]].filter(Boolean);
    const best = candidates.reduce((a, b) => (Math.abs(b.time - p.time) < Math.abs(a.time - p.time) ? b : a));
    return Math.abs(best.time - p.time) <= maxGapMs ? { ...p, hr: best.bpm } : p;
  });
  return { ...track, points };
}
