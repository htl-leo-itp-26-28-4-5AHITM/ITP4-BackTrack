import { useEffect, useMemo, useState } from 'react';
import type { Track, TrackPoint } from '../types';
import { DEFAULT_PITCH, PITCH_LENGTH_M, PITCH_WIDTH_M, toPitch, type Pitch } from './geo';
import { readPitchMap, toGeoPitch } from './pitchMap';
import { supabase } from './supabase';

// Auf welchem Platz wurde gespielt? Reihenfolge:
//   1. Platzvermessung des Spiels (Spiele-Seite), wenn die Einheit zu einem Spiel gehört
//   2. aus den GPS-Daten geschätzt (Mitte und Längsachse), wenn die Punkte nicht auf dem Beispielplatz liegen
//   3. DEFAULT_PITCH (Beispielplatz)

const MARGIN_M = 10;
const MAX_FIT_POINTS = 20_000;

/** Anteil der Punkte, die (mit etwas Rand) auf dem gegebenen Platz liegen. */
export function shareOnPitch(points: TrackPoint[], pitch: Pitch = DEFAULT_PITCH): number {
  if (!points.length) return 0;
  const step = Math.max(1, Math.floor(points.length / 2000));
  let inside = 0;
  let n = 0;
  for (let i = 0; i < points.length; i += step, n++) {
    const { x, y } = toPitch(points[i].lat, points[i].lon, pitch);
    if (x >= -MARGIN_M && x <= PITCH_LENGTH_M + MARGIN_M && y >= -MARGIN_M && y <= PITCH_WIDTH_M + MARGIN_M) inside++;
  }
  return inside / n;
}

const percentile = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))))];

/**
 * Schätzt den Platz aus den Aufenthaltsorten: Längsachse = Hauptachse der Punktwolke (PCA),
 * Mitte = Mitte zwischen dem 2. und 98. Perzentil entlang beider Achsen.
 * Funktioniert am besten mit den Daten mehrerer Spieler einer Einheit.
 */
export function fitPitch(points: TrackPoint[]): Pitch | undefined {
  if (points.length < 50) return undefined;
  const step = Math.max(1, Math.floor(points.length / MAX_FIT_POINTS));
  const sample = points.filter((_, i) => i % step === 0);
  const lat0 = sample.reduce((s, p) => s + p.lat, 0) / sample.length;
  const lon0 = sample.reduce((s, p) => s + p.lon, 0) / sample.length;
  const kx = (Math.PI / 180) * 6_371_000 * Math.cos((lat0 * Math.PI) / 180);
  const ky = (Math.PI / 180) * 6_371_000;
  const local = sample.map((p) => ({ e: (p.lon - lon0) * kx, n: (p.lat - lat0) * ky }));

  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const p of local) {
    sxx += p.e * p.e;
    syy += p.n * p.n;
    sxy += p.e * p.n;
  }
  const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy); // Hauptachse gegenüber Osten
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const along = local.map((p) => p.e * cos + p.n * sin).sort((a, b) => a - b);
  const across = local.map((p) => -p.e * sin + p.n * cos).sort((a, b) => a - b);
  const ca = (percentile(along, 0.02) + percentile(along, 0.98)) / 2;
  const cc = (percentile(across, 0.02) + percentile(across, 0.98)) / 2;
  const e = ca * cos - cc * sin;
  const n = ca * sin + cc * cos;
  return { centerLat: lat0 + n / ky, centerLon: lon0 + e / kx, rotationDeg: (angle * 180) / Math.PI };
}

/** Platz für Tracks ohne Vermessung: Beispielplatz, falls die Daten dort liegen, sonst geschätzt. */
export function pitchForTracks(tracks: Track[]): Pitch {
  const points = tracks.flatMap((t) => t.points);
  if (!points.length || shareOnPitch(points) >= 0.5) return DEFAULT_PITCH;
  return fitPitch(points) ?? DEFAULT_PITCH;
}

/** Vermessung des Spiels zu einer Einheit, falls vorhanden und vollständig. */
export async function loadEinheitPitch(einheitId: string): Promise<Pitch | undefined> {
  const { data, error } = await supabase.from('einheiten').select('spiel_id, spiele(pitch)').eq('id', einheitId).maybeSingle();
  if (error || !data) return undefined;
  const spiel = (data as { spiele?: { pitch: unknown } | { pitch: unknown }[] | null }).spiele;
  const raw = Array.isArray(spiel) ? spiel[0]?.pitch : spiel?.pitch;
  return raw ? toGeoPitch(readPitchMap(raw)) : undefined;
}

/** Platz für die Heatmaps einer Einheit. */
export function useEinheitPitch(einheitId: string | undefined, tracks: Track[]): Pitch {
  const [measured, setMeasured] = useState<{ id: string; pitch?: Pitch }>();
  useEffect(() => {
    if (!einheitId) return;
    let live = true;
    loadEinheitPitch(einheitId)
      .catch(() => undefined)
      .then((pitch) => live && setMeasured({ id: einheitId, pitch }));
    return () => {
      live = false;
    };
  }, [einheitId]);
  const fitted = useMemo(() => pitchForTracks(tracks), [tracks]);
  return (measured?.id === einheitId && measured?.pitch) || fitted;
}
