import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_PITCH, haversine, PITCH_LENGTH_M, PITCH_WIDTH_M, toPitch } from './geo';
import { fitPitch, pitchForTracks, shareOnPitch } from './pitchFit';
import { readPitchMap, toGeoPitch } from './pitchMap';
import { importFiles } from './import';
import { assertNormalized } from './normalization';
import { buildOccupancyFrames } from './occupancy';
import type { Track } from '../types';

beforeAll(() => {
  globalThis.DOMParser = new JSDOM().window.DOMParser;
});

// Testspiel am Sportplatz der Union Pucking (npm run samples:spiel).
async function loadGame() {
  const zip = readFileSync(new URL('../../public/samples/spiel-pucking-2026-12-12.zip', import.meta.url));
  return importFiles([new File([zip], 'spiel-pucking-2026-12-12.zip')]);
}

const axisDiff = (a: number, b: number) => {
  const d = Math.abs((((a - b) % 180) + 180) % 180);
  return Math.min(d, 180 - d); // Längsachse ohne Richtung
};

describe('Testspiel Union Pucking', () => {
  let tracks: Track[];
  beforeAll(async () => {
    const result = await loadGame();
    expect(result.errors).toEqual([]);
    tracks = result.tracks;
  }, 120_000); // 11 Dateien mit je 5400 Punkten, jsdom ist langsam

  it('imports all 11 players from FIT, TCX and GPX with names from index.json', () => {
    expect(tracks).toHaveLength(11);
    expect(new Set(tracks.map((t) => t.source?.format))).toEqual(new Set(['fit', 'tcx', 'gpx']));
    const reiter = tracks.find((t) => t.player.number === 9)!;
    expect(reiter.player).toMatchObject({ name: 'Michael Reiter', position: 'Sturm' });
    expect(new Date(reiter.points[0].time).toISOString()).toBe('2026-12-12T09:10:00.000Z'); // 10:10 MEZ
    expect(reiter.points[0].temp).toBeDefined();
    expect(tracks.find((t) => t.player.number === 8)!.points.every((p) => p.hr === undefined)).toBe(true);
  });

  it('does not lie on the default sample pitch', () => {
    expect(shareOnPitch(tracks.flatMap((t) => t.points))).toBe(0);
  });

  it('finds the pitch from the data (center within 5 m, long axis within 5°)', () => {
    const measured = toGeoPitch(
      readPitchMap({
        corners: [
          [48.1960182, 14.1980051],
          [48.1960514, 14.1989368],
          [48.1951576, 14.1990084],
          [48.1951244, 14.1980768],
        ],
      }),
    )!;
    const fitted = pitchForTracks(tracks);
    expect(haversine(fitted.centerLat, fitted.centerLon, measured.centerLat, measured.centerLon)).toBeLessThan(5);
    expect(axisDiff(fitted.rotationDeg, measured.rotationDeg)).toBeLessThan(5);
    expect(shareOnPitch(tracks.flatMap((t) => t.points), fitted)).toBeGreaterThan(0.99);
  });

  it('produces normalized heatmaps on the detected pitch', () => {
    const pitch = pitchForTracks(tracks);
    const frames = buildOccupancyFrames(tracks, { pitch, windowMs: 5 * 60_000 });
    expect(frames.length).toBeGreaterThanOrEqual(18); // 2 × 45 min in 5-min-Fenstern
    assertNormalized(frames);
  });

  it('places the goalkeeper near a goal line', () => {
    const pitch = pitchForTracks(tracks);
    const keeper = tracks.find((t) => t.player.number === 1)!;
    const xs = keeper.points.slice(0, 2700).map((p) => toPitch(p.lat, p.lon, pitch).x);
    const avg = xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(Math.min(avg, PITCH_LENGTH_M - avg)).toBeLessThan(15);
  });
});

describe('pitchForTracks', () => {
  it('keeps the default pitch when the data lies on it', () => {
    const points = Array.from({ length: 200 }, (_, i) => ({ time: i * 1000, lat: DEFAULT_PITCH.centerLat, lon: DEFAULT_PITCH.centerLon + i * 1e-6 }));
    expect(pitchForTracks([{ id: 'a', player: { name: 'A' }, points }])).toBe(DEFAULT_PITCH);
  });

  it('needs enough points to fit', () => {
    expect(fitPitch([])).toBeUndefined();
    expect(PITCH_WIDTH_M).toBe(68);
  });
});
