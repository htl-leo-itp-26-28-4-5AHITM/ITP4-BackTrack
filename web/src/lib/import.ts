import type { Player, SourceFormat, Track } from '../types';
import { mergeHeartRate, parseAppleHeartRate } from './apple';
import { parseTrackJson } from './export';
import { parseFit } from './fit';
import { parseGpx } from './gpx';
import { parseTcx } from './tcx';
import { haversine } from './geo';
import { readZip } from './zip';

// Optionale index.json im ZIP mit Spielerdaten, gleiches Format wie public/samples/index.json.
export interface SessionInfo {
  title: string;
  kind: string;
  place: string;
}

interface Index {
  session?: SessionInfo;
  players?: (Player & { file: string })[];
}

export interface ImportResult {
  tracks: Track[];
  session?: SessionInfo;
  errors: string[];
}

export const ACCEPTED_FILES = '.gpx,.tcx,.fit,.json,.zip';
const TRACK_FILE = /\.(gpx|tcx|fit|json)$/i;

interface Entry {
  name: string;
  format: SourceFormat;
  bytes: () => Promise<Uint8Array>;
}

const baseName = (path: string) => path.split('/').pop()!;
const formatOf = (name: string) => name.split('.').pop()!.toLowerCase() as SourceFormat;

// Je mehr Sensordaten ein Format enthält, desto lieber wird es bei Duplikaten behalten.
const RICHNESS: Record<SourceFormat, number> = { fit: 4, tcx: 3, json: 2, gpx: 1 };

// Gleiche Aktivität = gleicher Start und gleiches Ende (je höchstens 1 s Unterschied) und an fünf
// Zeitpunkten über die Aufzeichnung (0 %, 25 %, 50 %, 75 %, 100 %) höchstens 5 m auseinander.
// Nur der erste Punkt reicht nicht: Beim Anpfiff starten alle Spieler gleichzeitig, oft nah beieinander.
// Mit Toleranz statt Rundung, weil z. B. FIT Positionen in Semicircles speichert und Rundungsgrenzen sonst stören.
const SAME_TIME_MS = 1000;
const SAME_PLACE_M = 5;
const PROBES = [0, 0.25, 0.5, 0.75, 1];

export interface Fingerprint {
  start: number;
  end: number;
  probes: [number, number][]; // [lat, lon] an den PROBES-Zeitpunkten
}

export function fingerprintOf(track: Track): Fingerprint {
  const pts = track.points;
  const start = pts[0].time;
  const end = pts[pts.length - 1].time;
  let i = 0;
  const probes = PROBES.map((f) => {
    const t = start + f * (end - start);
    while (i + 1 < pts.length && pts[i + 1].time <= t) i++;
    return [pts[i].lat, pts[i].lon] as [number, number];
  });
  return { start, end, probes };
}

// Als Text für die Datenbank: "start:end:lat,lon;lat,lon;..."
export const fingerprint = (track: Track) => {
  const f = fingerprintOf(track);
  return `${f.start}:${f.end}:${f.probes.map(([la, lo]) => `${la.toFixed(7)},${lo.toFixed(7)}`).join(';')}`;
};

export function parseFingerprint(text: string): Fingerprint | undefined {
  const [start, end, rest] = text.split(':');
  const probes = (rest ?? '').split(';').map((p) => p.split(',').map(Number) as [number, number]);
  const ok = Number.isFinite(+start) && Number.isFinite(+end) && probes.length === PROBES.length && probes.every((p) => p.length === 2 && p.every(Number.isFinite));
  return ok ? { start: +start, end: +end, probes } : undefined;
}

export const sameActivity = (a: Fingerprint, b: Fingerprint) =>
  Math.abs(a.start - b.start) <= SAME_TIME_MS &&
  Math.abs(a.end - b.end) <= SAME_TIME_MS &&
  a.probes.every((p, i) => haversine(p[0], p[1], b.probes[i][0], b.probes[i][1]) <= SAME_PLACE_M);

/** Entfernt doppelte Aktivitäten (z. B. dieselbe Einheit als GPX und als FIT) und behält die reichhaltigste Datei. */
export function dedupe(tracks: Track[]): { tracks: Track[]; duplicates: string[] } {
  const kept: Track[] = [];
  const duplicates: string[] = [];
  for (const t of tracks) {
    const i = kept.findIndex((k) => sameActivity(fingerprintOf(k), fingerprintOf(t)));
    if (i < 0) {
      kept.push(t);
      continue;
    }
    const prev = kept[i];
    const keep = RICHNESS[t.source?.format ?? 'gpx'] > RICHNESS[prev.source?.format ?? 'gpx'] ? t : prev;
    const drop = keep === t ? prev : t;
    kept[i] = keep;
    duplicates.push(`${drop.source?.fileName ?? drop.id}: gleiche Aktivität wie ${keep.source?.fileName ?? keep.id}, übersprungen.`);
  }
  return { tracks: kept, duplicates };
}

function parse(entry: Entry, data: Uint8Array, player?: Player): Track {
  const name = baseName(entry.name);
  switch (entry.format) {
    case 'fit':
      return parseFit(data, name, player);
    case 'tcx':
      return parseTcx(new TextDecoder().decode(data), name, player);
    case 'json':
      return parseTrackJson(new TextDecoder().decode(data), name, player);
    default:
      return parseGpx(new TextDecoder().decode(data), name, player);
  }
}

// Nimmt GPX-, TCX-, FIT-, JSON- und ZIP-Dateien gemischt entgegen (auch den Apple-Health-Export).
// Fehlerhafte Dateien werden übersprungen und gemeldet.
export async function importFiles(files: File[]): Promise<ImportResult> {
  const result: ImportResult = { tracks: [], errors: [] };
  const entries: Entry[] = [];
  let index: Index = {};
  let appleXml: (() => Promise<string>) | undefined;

  for (const file of files) {
    if (/\.zip$/i.test(file.name)) {
      try {
        for (const entry of await readZip(file)) {
          const name = baseName(entry.name);
          if (name === 'index.json') index = JSON.parse(await entry.text());
          else if (name === 'export.xml' && /apple_health_export/i.test(entry.name)) appleXml = entry.text;
          else if (TRACK_FILE.test(name)) entries.push({ name: entry.name, format: formatOf(name), bytes: entry.bytes });
        }
      } catch (err) {
        result.errors.push(`${file.name}: ${(err as Error).message}`);
      }
    } else if (TRACK_FILE.test(file.name)) {
      entries.push({ name: file.name, format: formatOf(file.name), bytes: async () => new Uint8Array(await file.arrayBuffer()) });
    } else {
      result.errors.push(`${file.name}: nur .gpx, .tcx, .fit, .json und .zip werden unterstützt.`);
    }
  }

  const parsed: Track[] = [];
  for (const entry of entries) {
    const name = baseName(entry.name);
    try {
      const meta = index.players?.find((p) => p.file === name);
      const player = meta && { name: meta.name, number: meta.number, position: meta.position, hrMax: meta.hrMax };
      const data = await entry.bytes();
      const track = parse(entry, data, player);
      // Originaldatei aufheben, damit sie beim Hochladen mitgespeichert wird.
      track.source = { ...track.source!, file: new Blob([data]) };
      parsed.push(track);
    } catch (err) {
      result.errors.push((err as Error).message);
    }
  }

  // Apple-Health-Export: Puls aus export.xml zu den Workout-Routen dazunehmen.
  let tracks = parsed;
  if (appleXml && parsed.length) {
    try {
      const hr = parseAppleHeartRate(await appleXml());
      tracks = parsed.map((t) => mergeHeartRate(t, hr));
    } catch (err) {
      result.errors.push(`Apple Health: Puls konnte nicht gelesen werden (${(err as Error).message}).`);
    }
  }

  const unique = dedupe(tracks);
  result.tracks = unique.tracks;
  result.errors.push(...unique.duplicates);

  if (files.length && !entries.length && !result.errors.length) result.errors.push('Keine Aktivitätsdateien gefunden.');
  result.session = index.session;
  return result;
}
