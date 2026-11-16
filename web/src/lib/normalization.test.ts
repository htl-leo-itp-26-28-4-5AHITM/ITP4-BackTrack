import { describe, expect, it } from 'vitest';
import { assertNormalized, checkFrame, checkNormalization, DEFAULT_EPSILON } from './normalization';
import { buildOccupancyFrames } from './occupancy';
import { DEFAULT_PITCH } from './geo';
import type { Track } from '../types';

// Raster mit gegebener Summe, gleichmäßig auf rows × cols verteilt.
const uniform = (rows: number, cols: number, total = 1) =>
  Array.from({ length: rows }, () => new Array<number>(cols).fill(total / (rows * cols)));

describe('checkNormalization', () => {
  it('uses 1e-6 as default tolerance', () => {
    expect(DEFAULT_EPSILON).toBe(1e-6);
    expect(checkNormalization([uniform(2, 2)]).epsilon).toBe(1e-6);
  });

  it('passes a valid sequence of time steps', () => {
    const report = checkNormalization([uniform(4, 5), uniform(68, 105), [[0, 0], [1, 0]]]);
    expect(report.passed).toBe(true);
    expect(report.failures).toEqual([]);
    expect(report.steps).toHaveLength(3);
    for (const s of report.steps) expect(s.sum).toBeCloseTo(1, 12);
  });

  it('accepts small floating point deviations within epsilon (issue example)', () => {
    const report = checkNormalization([uniform(3, 3, 1), uniform(3, 3, 0.9999), uniform(3, 3, 1)], { epsilon: 0.001 });
    expect(report.passed).toBe(true);
    expect(report.steps[1].sum).toBeCloseTo(0.9999, 10);
  });

  it('rejects the same deviation with the default epsilon', () => {
    const report = checkNormalization([uniform(3, 3, 0.9999)]);
    expect(report.passed).toBe(false);
    expect(report.failures[0].deviation).toBeCloseTo(1e-4, 10);
  });

  it('checks every time step independently and reports failed steps with sum and deviation', () => {
    const report = checkNormalization([uniform(3, 3, 1), uniform(3, 3, 0.85), uniform(3, 3, 1.12)]);
    expect(report.passed).toBe(false);
    expect(report.steps.map((s) => s.passed)).toEqual([true, false, false]);
    expect(report.failures.map((f) => f.index)).toEqual([1, 2]);
    expect(report.failures[0].sum).toBeCloseTo(0.85, 10);
    expect(report.failures[0].deviation).toBeCloseTo(0.15, 10);
    expect(report.failures[1].sum).toBeCloseTo(1.12, 10);
    expect(report.failures[1].deviation).toBeCloseTo(0.12, 10);
    expect(report.failures[0].message).toMatch(/weicht um/);
  });

  it('uses the timestamp of a frame when given', () => {
    const report = checkNormalization([{ t: 1000, grid: uniform(2, 2) }, { t: 2000, grid: uniform(2, 2, 0.5) }]);
    expect(report.failures.map((f) => f.t)).toEqual([2000]);
  });

  it.each([
    ['NaN', NaN],
    ['Infinity', Infinity],
    ['Infinity', -Infinity],
    ['negative', -0.1],
  ])('fails on %s values', (reason, value) => {
    const grid = [
      [0.5, value],
      [0.5, 0.1],
    ];
    const step = checkFrame(grid);
    expect(step.passed).toBe(false);
    expect(Number.isNaN(step.sum)).toBe(true);
    expect(step.invalid).toEqual([{ row: 0, col: 1, value, reason }]);
  });

  it('fails on negative values even if the total is exactly 1', () => {
    const step = checkFrame([[0.6, 0.6, -0.2]]);
    expect(step.passed).toBe(false);
    expect(step.invalid[0].reason).toBe('negative');
  });

  it('fails on non-numeric cells', () => {
    const step = checkFrame([[0.5, '0.5' as unknown as number]]);
    expect(step.passed).toBe(false);
    expect(step.invalid[0].reason).toBe('not-a-number');
  });

  it('fails on empty grids and empty input', () => {
    expect(checkFrame([]).passed).toBe(false);
    expect(checkFrame([[]]).passed).toBe(false);
    expect(checkNormalization([]).passed).toBe(false);
  });

  it('does not normalize the input', () => {
    const grid = uniform(2, 2, 2);
    checkNormalization([grid]);
    expect(grid[0][0]).toBe(0.5);
  });

  it('includes the cell area for probability densities', () => {
    // 10 × 10 Zellen à 2 m × 2 m = 4 m², Dichte 1/400 pro m² → Masse 1
    const density = uniform(10, 10, 1 / 4);
    expect(checkNormalization([density]).passed).toBe(false);
    expect(checkNormalization([density], { cellArea: 4 }).passed).toBe(true);
  });

  it('rejects invalid options', () => {
    expect(() => checkNormalization([uniform(1, 1)], { epsilon: -1 })).toThrow(RangeError);
    expect(() => checkNormalization([uniform(1, 1)], { cellArea: 0 })).toThrow(RangeError);
  });

  it('assertNormalized throws a message listing every failed time step', () => {
    expect(() => assertNormalized([uniform(2, 2)])).not.toThrow();
    expect(() => assertNormalized([uniform(2, 2), uniform(2, 2, 0.85), uniform(2, 2, 1.12)])).toThrow(
      /2 von 3 Zeitschritten[\s\S]*t=1:[\s\S]*t=2:/,
    );
  });
});

describe('occupancy heatmaps', () => {
  // Spieler läuft 5 Minuten lang mit 1 Hz Kreise um den Mittelpunkt, kurz auch außerhalb des Feldes.
  const start = Date.UTC(2026, 10, 1, 18, 0, 0);
  const metersToLat = (m: number) => m / 111_195;
  const metersToLon = (m: number) => m / (111_195 * Math.cos((DEFAULT_PITCH.centerLat * Math.PI) / 180));
  const track: Track = {
    id: 'test',
    player: { name: 'Test' },
    points: Array.from({ length: 300 }, (_, i) => {
      const r = i > 250 && i < 260 ? 80 : 30; // 80 m = außerhalb
      return {
        time: start + i * 1000,
        lat: DEFAULT_PITCH.centerLat + metersToLat(r * Math.sin(i / 10)),
        lon: DEFAULT_PITCH.centerLon + metersToLon(r * Math.cos(i / 10)),
      };
    }),
  };

  it('generated probability masses sum to 1 in every time step', () => {
    const frames = buildOccupancyFrames([track], { cellSize: 1, windowMs: 60_000 });
    expect(frames).toHaveLength(5);
    assertNormalized(frames);
  });

  it('generated densities sum to 1 when the cell area is included', () => {
    const frames = buildOccupancyFrames([track], { cellSize: 2.5, windowMs: 30_000, density: true });
    expect(checkNormalization(frames).passed).toBe(false);
    assertNormalized(frames, { cellArea: 2.5 * 2.5 });
  });

  it('works for several players in one heatmap', () => {
    const shifted = { ...track, id: 't2', points: track.points.map((p) => ({ ...p, lat: p.lat + metersToLat(5) })) };
    assertNormalized(buildOccupancyFrames([track, shifted], { cellSize: 3 }));
  });
});
