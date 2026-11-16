import type { SourceFormat, Track, TrackPoint } from '../types';
import { check, supabase } from './supabase';

// Messdaten liegen in der Tabelle "tracks" (Supabase). Punkte kompakt als
// [zeit, lat, lon, puls, höhe, kadenz, temperatur, tempo, strecke, leistung]. Fehlende Werte sind null,
// null am Ende wird weggelassen. Alte Einträge mit nur [zeit, lat, lon, puls] bleiben lesbar.
// Welche Tracks jemand laden darf, entscheiden die Regeln in der Datenbank.

type Packed = [number, number, number, ...(number | null)[]];
const EXTRA = ['hr', 'ele', 'cad', 'temp', 'speed', 'dist', 'power'] as const;

export const pack = (points: TrackPoint[]): Packed[] =>
  points.map((p) => {
    const row: Packed = [p.time, p.lat, p.lon, ...EXTRA.map((k) => p[k] ?? null)];
    while (row.length > 3 && row[row.length - 1] === null) row.pop();
    return row;
  });

export const unpack = (rows: Packed[]): TrackPoint[] =>
  rows.map(([time, lat, lon, ...rest]) => {
    const p: TrackPoint = { time, lat, lon };
    EXTRA.forEach((k, i) => {
      const v = rest[i];
      if (v !== null && v !== undefined) p[k] = v;
    });
    return p;
  });

// Spalten zu Herkunft und Duplikat-Kennung, die mit jedem Track gespeichert werden.
export const trackMeta = (t: Track, fingerprint: string) => ({
  start_ms: t.points[0].time,
  fingerprint,
  source_format: t.source?.format ?? null,
  source_name: t.source?.fileName ?? null,
  sport: t.source?.sport ?? null,
  device: t.source?.device ?? null,
  calories: t.source?.calories ?? null,
});

// Originaldateien (FIT, GPX, ...) im privaten Storage-Bucket "originals" unter <team>/<track>.<format>.
export const ORIGINALS_BUCKET = 'originals';
export const originalPath = (teamId: string, track: Track) =>
  `${teamId}/${encodeURIComponent(track.id.replace(`${teamId}:`, ''))}.${track.source?.format ?? 'gpx'}`;

// Tracks ändern sich nach dem Hochladen nicht mehr, deshalb im Speicher zwischenspeichern.
const cache = new Map<string, Track>();

interface Row {
  id: string;
  points: Packed[];
  source_format: SourceFormat | null;
  source_name: string | null;
  sport: string | null;
  device: string | null;
  calories: number | null;
}

export const db = {
  async getTracks(ids: string[]): Promise<Track[]> {
    const missing = ids.filter((id) => !cache.has(id));
    if (missing.length) {
      const rows = check(
        await supabase.from('tracks').select('id, points, source_format, source_name, sport, device, calories').in('id', missing),
      ) as Row[];
      for (const r of rows) {
        cache.set(r.id, {
          id: r.id,
          player: { name: '' },
          points: unpack(r.points),
          source: r.source_format
            ? {
                format: r.source_format,
                fileName: r.source_name ?? '',
                sport: r.sport ?? undefined,
                device: r.device ?? undefined,
                calories: r.calories ?? undefined,
              }
            : undefined,
        });
      }
    }
    return ids.map((id) => cache.get(id)).filter((t): t is Track => t !== undefined);
  },

  // Originaldatei herunterladen (nur Trainer des Teams, siehe Storage-Regeln in schema.sql).
  async getOriginal(teamId: string, track: Track): Promise<Blob> {
    const { data, error } = await supabase.storage.from(ORIGINALS_BUCKET).download(originalPath(teamId, track));
    if (error) throw new Error(error.message);
    return data;
  },

  forget(ids: string[]) {
    ids.forEach((id) => cache.delete(id));
  },
};
