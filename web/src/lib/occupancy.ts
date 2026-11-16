import type { Track } from '../types';
import { DEFAULT_PITCH, PITCH_LENGTH_M, PITCH_WIDTH_M, toPitch, type Pitch } from './geo';
import type { HeatmapFrame } from './normalization';

// Aufenthaltswahrscheinlichkeit auf dem Spielfeld pro Zeitfenster, als Grundlage für die Heatmap.
// P_t(i, j) = Anteil der Messpunkte im Zeitfenster t, die in Zelle (i, j) liegen.

export interface OccupancyOptions {
  /** Kantenlänge einer Zelle in Metern (Standard 1 m). */
  cellSize?: number;
  /** Länge eines Zeitschritts in ms (Standard 60 s). */
  windowMs?: number;
  /** true: Werte als Dichte pro m² statt als Wahrscheinlichkeitsmasse. */
  density?: boolean;
  pitch?: Pitch;
}

export interface OccupancyFrame extends HeatmapFrame {
  t: number; // Beginn des Zeitfensters (Unix ms)
  samples: number; // Messpunkte auf dem Feld in diesem Fenster
}

export function gridSize(cellSize: number) {
  return { rows: Math.ceil(PITCH_WIDTH_M / cellSize), cols: Math.ceil(PITCH_LENGTH_M / cellSize) };
}

/**
 * Erzeugt für jedes Zeitfenster eine normierte Heatmap. Zeitfenster ohne Messpunkte auf dem Feld
 * werden ausgelassen, weil dort keine Verteilung existiert.
 */
export function buildOccupancyFrames(tracks: Track[], options: OccupancyOptions = {}): OccupancyFrame[] {
  const cellSize = options.cellSize ?? 1;
  const windowMs = options.windowMs ?? 60_000;
  const pitch = options.pitch ?? DEFAULT_PITCH;
  const { rows, cols } = gridSize(cellSize);
  const points = tracks.flatMap((t) => t.points);
  if (!points.length) return [];

  const start = Math.min(...points.map((p) => p.time));
  const counts = new Map<number, { grid: number[][]; n: number }>();

  for (const p of points) {
    const { x, y } = toPitch(p.lat, p.lon, pitch);
    if (!(x >= 0 && x <= PITCH_LENGTH_M && y >= 0 && y <= PITCH_WIDTH_M)) continue;
    const step = Math.floor((p.time - start) / windowMs);
    let frame = counts.get(step);
    if (!frame) {
      frame = { grid: Array.from({ length: rows }, () => new Array<number>(cols).fill(0)), n: 0 };
      counts.set(step, frame);
    }
    // Punkte genau auf der Seiten- oder Torlinie gehören zur letzten Zelle.
    const col = Math.min(cols - 1, Math.floor(x / cellSize));
    const row = Math.min(rows - 1, Math.floor(y / cellSize));
    frame.grid[row][col]++;
    frame.n++;
  }

  const scale = options.density ? cellSize * cellSize : 1;
  return [...counts.entries()]
    .sort(([a], [b]) => a - b)
    .map(([step, { grid, n }]) => ({
      t: start + step * windowMs,
      samples: n,
      grid: grid.map((row) => row.map((c) => c / n / scale)),
    }));
}
