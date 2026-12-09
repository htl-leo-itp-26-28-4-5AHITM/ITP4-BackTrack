import { memo } from 'react';
import { Bar, Line } from 'react-chartjs-2';
import type { Metrics } from '../types';
import { baseOptions, themeColors } from '../lib/chart';
import { fmt } from '../lib/format';
import { convertSpeed, formatPace, speedLabel, type SpeedUnit } from '../lib/units';

// Tempo-Werte für ein Diagramm in der gewählten Einheit. Pace über 20 min/km gilt als Stehen (Lücke).
const speedData = (m: Metrics, unit: SpeedUnit) =>
  m.series.map((s) => {
    if (s.kmh === null) return null;
    const v = convertSpeed(s.kmh, unit);
    return v === undefined || (unit === 'pace' && v > 20) ? null : v;
  });

const tick = new Intl.NumberFormat('de-AT', { maximumFractionDigits: 1 });

// y-Achse fürs Tempo. Bei Pace umgedreht, damit schneller weiterhin oben ist.
function speedAxis(unit: SpeedUnit, base: ReturnType<typeof baseOptions>['scales']['y']) {
  return {
    ...base,
    beginAtZero: unit !== 'pace',
    reverse: unit === 'pace',
    title: { display: true, text: speedLabel(unit) },
    ticks: { callback: (v: string | number) => (unit === 'pace' ? formatPace(Number(v)) : tick.format(Number(v))) },
  };
}

const speedTooltip = (unit: SpeedUnit) => (v: number) => `${unit === 'pace' ? formatPace(v) : fmt.kmh(v)} ${speedLabel(unit)}`;

const minuteLabels = (m: Metrics[]) =>
  Array.from({ length: Math.max(...m.map((x) => x.series.length)) }, (_, i) => `${i}'`);

// Tempo (Fläche) und Puls (Linie) pro Minute. Die Halbzeitpause bleibt als Lücke sichtbar.
// onMinute meldet die Minute unter der Maus (bzw. dem Finger), null beim Verlassen.
// memo: so zeichnet sich das Diagramm nicht bei jeder Mausbewegung neu, wenn sich nur die Minute ändert.
export const SpeedHrChart = memo(function SpeedHrChart({
  metrics,
  unit = 'kmh',
  onMinute,
}: {
  metrics: Metrics;
  unit?: SpeedUnit;
  onMinute?: (minute: number | null) => void;
}) {
  const c = themeColors();
  const base = baseOptions();
  return (
    <div className="chart" style={{ height: 260 }} onMouseLeave={() => onMinute?.(null)}>
      <Line
        data={{
          labels: minuteLabels([metrics]),
          datasets: [
            {
              label: `Tempo (${speedLabel(unit)})`,
              data: speedData(metrics, unit),
              borderColor: c.accent,
              backgroundColor: `${c.accent}22`,
              fill: 'origin',
              borderWidth: 2,
              pointRadius: 0,
              tension: 0.35,
              yAxisID: 'y',
            },
            {
              label: 'Puls (bpm)',
              data: metrics.series.map((s) => s.hr),
              borderColor: c.hr,
              borderWidth: 1.5,
              borderDash: [4, 3],
              pointRadius: 0,
              tension: 0.35,
              yAxisID: 'hr',
            },
          ],
        }}
        options={{
          ...base,
          plugins: {
            ...base.plugins,
            tooltip: {
              ...base.plugins.tooltip,
              callbacks: {
                label: (ctx) =>
                  ctx.dataset.yAxisID === 'y'
                    ? ` Tempo: ${speedTooltip(unit)(ctx.parsed.y ?? 0)}`
                    : ` Puls: ${fmt.int(ctx.parsed.y ?? 0)} bpm`,
              },
            },
          },
          onHover: (_e, active) => onMinute?.(active.length ? metrics.series[active[0].index]?.minute ?? null : null),
          scales: {
            x: base.scales.x,
            y: speedAxis(unit, base.scales.y),
            hr: {
              position: 'right',
              grid: { display: false },
              border: { display: false },
              suggestedMin: 80,
              title: { display: true, text: 'bpm' },
            },
          },
        }}
      />
    </div>
  );
});

// Tempo von zwei Spielern über die Zeit.
// onMinute wie bei SpeedHrChart: Minute unter der Maus, null beim Verlassen.
export const CompareSpeedChart = memo(function CompareSpeedChart({
  a,
  b,
  unit = 'kmh',
  onMinute,
}: {
  a: { name: string; metrics: Metrics };
  b: { name: string; metrics: Metrics };
  unit?: SpeedUnit;
  onMinute?: (minute: number | null) => void;
}) {
  const c = themeColors();
  const base = baseOptions();
  return (
    <div className="chart" style={{ height: 260 }} onMouseLeave={() => onMinute?.(null)}>
      <Line
        data={{
          labels: minuteLabels([a.metrics, b.metrics]),
          datasets: [
            { label: a.name, data: speedData(a.metrics, unit), borderColor: c.accent, backgroundColor: c.accent },
            { label: b.name, data: speedData(b.metrics, unit), borderColor: c.second, backgroundColor: c.second },
          ].map((d) => ({ ...d, borderWidth: 2, pointRadius: 0, tension: 0.35 })),
        }}
        options={{
          ...base,
          plugins: {
            ...base.plugins,
            tooltip: { ...base.plugins.tooltip, callbacks: { label: (ctx) => ` ${ctx.dataset.label}: ${speedTooltip(unit)(ctx.parsed.y ?? 0)}` } },
          },
          onHover: (_e, active) => onMinute?.(active.length ? active[0].index : null),
          scales: { ...base.scales, y: speedAxis(unit, base.scales.y) },
        }}
      />
    </div>
  );
});

// Strecke pro Spieler, sortiert, für die Übersicht.
export function DistanceChart({ rows }: { rows: { name: string; km: number }[] }) {
  const c = themeColors();
  const base = baseOptions();
  return (
    <div className="chart" style={{ height: Math.max(300, rows.length * 44) }}>
      <Bar
        data={{
          labels: rows.map((r) => r.name),
          datasets: [
            {
              label: 'Strecke (km)',
              data: rows.map((r) => Number(r.km.toFixed(2))),
              backgroundColor: rows.map((_, i) => (i === 0 ? c.accent : c.second)),
              borderRadius: 4,
              barThickness: 18,
            },
          ],
        }}
        options={{
          ...base,
          indexAxis: 'y',
          interaction: { mode: 'nearest', intersect: true },
          plugins: {
            ...base.plugins,
            tooltip: { ...base.plugins.tooltip, callbacks: { label: (ctx) => ` ${fmt.km(ctx.parsed.x ?? 0)} km` } },
          },
          scales: {
            x: { ...base.scales.y, title: { display: true, text: 'km' } },
            y: { grid: { display: false }, border: { display: false }, ticks: { color: c.ink } },
          },
        }}
      />
    </div>
  );
}
