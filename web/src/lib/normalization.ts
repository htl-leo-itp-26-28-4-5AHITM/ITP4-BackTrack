// Normalisierungstest für Heatmaps (Issue #13).
//
// Eine Heatmap als Aufenthaltswahrscheinlichkeit muss zu jedem Zeitschritt t die Bedingung
//   Σ_i Σ_j P_t(i, j) = 1
// erfüllen. Bei Wahrscheinlichkeitsdichten (Wert pro m²) wird jede Zelle mit ihrer Fläche gewichtet:
//   Σ_i Σ_j p_t(i, j) · A = 1
//
// Die Heatmap wird hier bewusst NICHT vorher normalisiert, sonst würden Fehler in der Berechnung versteckt.

export const DEFAULT_EPSILON = 1e-6;

/** Ein Zeitschritt: Raster [Zeile][Spalte] und optional ein Zeitstempel bzw. eine Bezeichnung. */
export interface HeatmapFrame {
  t?: number;
  grid: number[][];
}

export interface NormalizationOptions {
  /** Erlaubte Abweichung von 1 (Standard 1e-6). */
  epsilon?: number;
  /**
   * Fläche einer Zelle, wenn die Werte Dichten sind (z. B. in m²). Ohne Angabe sind die Werte
   * Wahrscheinlichkeitsmassen und werden direkt summiert.
   */
  cellArea?: number;
}

export type InvalidReason = 'NaN' | 'Infinity' | 'negative' | 'not-a-number';

export interface InvalidCell {
  row: number;
  col: number;
  value: unknown;
  reason: InvalidReason;
}

export interface StepResult {
  /** Index des Zeitschritts in der Eingabe (0-basiert). */
  index: number;
  /** Zeitstempel aus dem Frame, sonst der Index. */
  t: number;
  /** Berechnete Summe (bei Dichten inkl. Zellfläche). NaN, wenn ungültige Werte vorkommen. */
  sum: number;
  /** |Summe − 1| */
  deviation: number;
  passed: boolean;
  invalid: InvalidCell[];
  /** Lesbare Fehlerbeschreibung, leer wenn bestanden. */
  message: string;
}

export interface NormalizationReport {
  passed: boolean;
  epsilon: number;
  steps: StepResult[];
  /** Nur die fehlgeschlagenen Zeitschritte. */
  failures: StepResult[];
}

function classify(value: unknown): InvalidReason | undefined {
  if (typeof value !== 'number') return 'not-a-number';
  if (Number.isNaN(value)) return 'NaN';
  if (!Number.isFinite(value)) return 'Infinity';
  if (value < 0) return 'negative';
  return undefined;
}

/** Prüft einen einzelnen Zeitschritt. */
export function checkFrame(frame: HeatmapFrame | number[][], index = 0, options: NormalizationOptions = {}): StepResult {
  const epsilon = options.epsilon ?? DEFAULT_EPSILON;
  if (!(epsilon >= 0) || !Number.isFinite(epsilon)) throw new RangeError(`Ungültige Toleranz epsilon=${epsilon}`);
  const area = options.cellArea ?? 1;
  if (!(area > 0) || !Number.isFinite(area)) throw new RangeError(`Ungültige Zellfläche cellArea=${options.cellArea}`);

  const { grid, t } = Array.isArray(frame) ? { grid: frame, t: undefined } : frame;
  const invalid: InvalidCell[] = [];
  // Kahan-Summation, damit große Raster (z. B. 105 × 68) keine Rundungsfehler aufsammeln.
  let sum = 0;
  let carry = 0;
  let cells = 0;

  if (!Array.isArray(grid)) {
    return result(index, t, NaN, [], 'Kein Raster übergeben.');
  }
  grid.forEach((row, r) => {
    if (!Array.isArray(row)) {
      invalid.push({ row: r, col: -1, value: row, reason: 'not-a-number' });
      return;
    }
    row.forEach((value, c) => {
      cells++;
      const reason = classify(value);
      if (reason) {
        invalid.push({ row: r, col: c, value, reason });
        return;
      }
      const y = value * area - carry;
      const next = sum + y;
      carry = next - sum - y;
      sum = next;
    });
  });

  if (cells === 0) return result(index, t, 0, invalid, 'Leeres Raster, Summe 0 statt 1.');

  if (invalid.length) {
    const first = invalid.slice(0, 3).map((i) => `(${i.row}, ${i.col}) = ${String(i.value)} [${i.reason}]`).join(', ');
    const more = invalid.length > 3 ? ` und ${invalid.length - 3} weitere` : '';
    return result(index, t, NaN, invalid, `${invalid.length} ungültige Werte: ${first}${more}.`);
  }

  const deviation = Math.abs(sum - 1);
  if (deviation > epsilon) {
    return result(index, t, sum, invalid, `Summe ${sum} weicht um ${deviation} von 1 ab (epsilon ${epsilon}).`);
  }
  return { index, t: t ?? index, sum, deviation, passed: true, invalid, message: '' };
}

function result(index: number, t: number | undefined, sum: number, invalid: InvalidCell[], message: string): StepResult {
  return { index, t: t ?? index, sum, deviation: Number.isNaN(sum) ? NaN : Math.abs(sum - 1), passed: false, invalid, message };
}

/** Prüft jeden Zeitschritt unabhängig. Liefert alle Ergebnisse und die fehlgeschlagenen Schritte. */
export function checkNormalization(frames: (HeatmapFrame | number[][])[], options: NormalizationOptions = {}): NormalizationReport {
  const epsilon = options.epsilon ?? DEFAULT_EPSILON;
  const steps = frames.map((f, i) => checkFrame(f, i, options));
  const failures = steps.filter((s) => !s.passed);
  return { passed: frames.length > 0 && failures.length === 0, epsilon, steps, failures };
}

/** Wie checkNormalization, wirft aber einen Fehler mit allen fehlgeschlagenen Zeitschritten. */
export function assertNormalized(frames: (HeatmapFrame | number[][])[], options: NormalizationOptions = {}): void {
  const report = checkNormalization(frames, options);
  if (report.passed) return;
  if (!frames.length) throw new Error('Normalisierung verletzt: keine Zeitschritte.');
  const lines = report.failures.map((f) => `  t=${f.t}: ${f.message}`);
  throw new Error(`Normalisierung in ${report.failures.length} von ${frames.length} Zeitschritten verletzt:\n${lines.join('\n')}`);
}
