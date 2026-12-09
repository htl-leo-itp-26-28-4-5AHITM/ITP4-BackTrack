import { useMemo, useState, type ReactNode } from 'react';
import type { Metrics, Track } from '../types';
import Stat from '../components/Stat';
import PitchHeatmap from '../components/PitchHeatmap';
import ZoneBars from '../components/ZoneBars';
import { SpeedHrChart } from '../components/Charts';
import { fmt } from '../lib/format';
import { rank, SPEED_ZONES } from '../lib/metrics';
import { useSpeedUnit } from '../lib/units';
import { downloadTrack, type ExportFormat } from '../lib/export';

interface Props {
  track: Track;
  metrics: Metrics;
  all: Metrics[]; // alle Spieler der Einheit, für den Team-Rang (leer = kein Rang)
  choices: { id: string; label: string }[]; // Auswahl oben rechts: Spieler (Trainer) oder Einheiten (Spieler)
  value: string;
  onSelect: (id: string) => void;
  onOriginal?: () => void; // Originaldatei laden (nur Trainer)
  notes?: ReactNode; // Notizen-Bereich (nur Trainer)
}

const EXPORTS: { format: ExportFormat; label: string; hint: string }[] = [
  { format: 'gpx', label: 'GPX', hint: 'GPS-Strecke mit Zeit, Höhe und Puls' },
  { format: 'tcx', label: 'TCX', hint: 'GPS, Puls, Kadenz und Tempo' },
  { format: 'fit', label: 'FIT', hint: 'alle Sensordaten, z. B. für Garmin Connect' },
  { format: 'json', label: 'JSON', hint: 'internes BackTrack-Format' },
];

const SPORTS: Record<string, string> = {
  soccer: 'Fußball',
  running: 'Laufen',
  training: 'Training',
  generic: 'Allgemein',
  walking: 'Gehen',
  cycling: 'Radfahren',
};

export default function PlayerPage({ track, metrics: m, all, choices, value, onSelect, onOriginal, notes }: Props) {
  const src = track.source;
  const p = track.player;
  const speed = useSpeedUnit();
  // Minute, über der im Verlauf gerade die Maus steht: ihre Messpunkte leuchten auf der Heatmap grün.
  const [minute, setMinute] = useState<number | null>(null);
  const start = track.points[0]?.time ?? 0;
  const highlight = useMemo(
    () => (minute === null ? undefined : track.points.filter((x) => Math.floor((x.time - start) / 60_000) === minute)),
    [minute, track, start],
  );
  const at = minute === null ? undefined : m.series[minute];
  // Ab zwei Spielern: "Platz 2 von 4" unter den Kennzahlen
  const place = (get: (x: Metrics) => number | undefined) => {
    const v = get(m);
    if (all.length < 2 || v === undefined) return '';
    const values = all.map(get).filter((x): x is number => x !== undefined);
    return ` · Platz ${rank(v, values)} von ${values.length}`;
  };
  return (
    <div className="page">
      <section className="player-head">
        <span className="jersey jersey-lg">{p.number ?? '–'}</span>
        <div>
          <h2>{p.name}</h2>
          <p className="muted">
            {[p.position, `${fmt.min(m.durationMin)} min aktiv`, p.hrMax && `HFmax ${p.hrMax} bpm`].filter(Boolean).join(' · ')}
          </p>
        </div>
        <label className="select">
          <span className="sr-only">Auswahl</span>
          <select id="player-select" value={value} onChange={(e) => onSelect(e.target.value)}>
            {choices.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      </section>

      <div className="stats stats-4">
        <Stat label="Strecke" value={fmt.km(m.distanceKm)} unit="km" note={`${fmt.int(m.metersPerMin)} m/min${place((x) => x.distanceKm)}`} accent />
        <Stat label="Top-Speed" value={speed.num(m.maxSpeedKmh)} unit={speed.label} note={`Ø ${speed.text(m.avgSpeedKmh)}${place((x) => x.maxSpeedKmh)}`} />
        <Stat label="Puls" value={fmt.bpm(m.avgHr)} unit="bpm Ø" note={`max. ${fmt.bpm(m.maxHr)} bpm${place((x) => x.avgHr)}`} />
        <Stat label="Sprints" value={fmt.int(m.sprints)} note={`${m.accelerations} Antritte · ${m.decelerations} Abstopper${place((x) => x.sprints)}`} />
      </div>

      <section className="panel">
        <header className="panel-head">
          <h2>Verlauf</h2>
          <p className="legend">
            <span className="key key-accent" /> Tempo <span className="key key-hr" /> Puls
          </p>
        </header>
        <SpeedHrChart metrics={m} unit={speed.unit} onMinute={setMinute} />
      </section>

      <div className="grid-2">
        <section className="panel">
          <header className="panel-head">
            <h2>Heatmap</h2>
            <p className="muted small">
              {at && highlight?.length ? (
                <>
                  <span className="key key-marker" /> Minute {at.minute}'
                  {at.kmh !== null && ` · ${speed.text(at.kmh)}`}
                  {at.hr !== null && ` · ${fmt.int(at.hr)} bpm`}
                </>
              ) : (
                'Im Verlauf über eine Minute fahren, um die Position zu sehen'
              )}
            </p>
          </header>
          <PitchHeatmap tracks={[track]} highlight={highlight} />
        </section>

        <section className="panel">
          <header className="panel-head">
            <h2>Halbzeiten</h2>
          </header>
          {m.halves.length === 2 ? (
            <HalvesTable halves={m.halves} />
          ) : (
            <p className="muted">Keine Halbzeitpause erkannt (Pause von mehr als 2 Minuten).</p>
          )}
        </section>
      </div>

      <section className="panel">
        <header className="panel-head">
          <h2>Sprints</h2>
          <p className="muted">{m.sprintEvents.length ? `${m.sprintEvents.length} Sprints, nach Spielminute` : ''}</p>
        </header>
        {m.sprintEvents.length ? (
          <div className="table-wrap">
            <table className="table table-compact">
              <thead>
                <tr>
                  <th>Minute</th>
                  <th className="num">Dauer (s)</th>
                  <th className="num">Strecke (m)</th>
                  <th className="num">Top ({speed.label})</th>
                  <th className="num">Antritt (m/s²)</th>
                  <th className="num">Ø Puls</th>
                </tr>
              </thead>
              <tbody>
                {m.sprintEvents.map((e) => (
                  <tr key={e.start}>
                    <td>{fmt.int(Math.floor(e.offsetMin) + 1)}.</td>
                    <td className="num">{fmt.int(e.durationS)}</td>
                    <td className="num">{fmt.int(e.distanceM)}</td>
                    <td className="num">{speed.num(e.maxKmh)}</td>
                    <td className="num">{fmt.kmh(e.peakAccel)}</td>
                    <td className="num">{fmt.bpm(e.avgHr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">Keine Sprints erkannt.</p>
        )}
      </section>

      <div className="grid-2">
        <section className="panel">
          <header className="panel-head">
            <h2>Strecke pro Tempozone</h2>
          </header>
          <ZoneBars
            rows={m.speedZones.map((z, i) => ({ label: z.label, range: speed.range(SPEED_ZONES[i].from, SPEED_ZONES[i].to), value: z.meters, display: `${fmt.int(z.meters)} m` }))}
          />
        </section>
        <section className="panel">
          <header className="panel-head">
            <h2>Zeit pro Pulszone</h2>
          </header>
          <ZoneBars
            rows={m.hrZones.map((z) => ({ label: z.label, range: z.range, value: z.minutes, display: `${fmt.min(z.minutes)} min` }))}
          />
        </section>
      </div>

      {notes}

      <section className="panel">
        <header className="panel-head">
          <h2>Daten &amp; Export</h2>
          <p className="muted">
            {[
              src && `${src.format.toUpperCase()}${src.fileName ? ` · ${src.fileName}` : ''}`,
              src?.device,
              src?.sport && (SPORTS[src.sport] ?? src.sport),
              src?.calories !== undefined && `${fmt.int(src.calories)} kcal`,
              m.elevationGainM !== undefined && `${fmt.int(m.elevationGainM)} Hm`,
              `${fmt.int(track.points.length)} Messpunkte`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </header>
        <div className="export-row">
          {EXPORTS.map((x) => (
            <button key={x.format} className="btn" title={x.hint} onClick={() => downloadTrack(track, x.format)}>
              {x.label}
            </button>
          ))}
          {onOriginal && src && (
            <button className="btn" title="Die ursprünglich hochgeladene Datei" onClick={onOriginal}>
              Originaldatei
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

function HalvesTable({ halves }: { halves: Metrics['halves'] }) {
  const [h1, h2] = halves;
  const speed = useSpeedUnit();
  const rows: [string, (h: typeof h1) => number, (v: number) => string][] = [
    ['Strecke (km)', (h) => h.distanceKm, fmt.km],
    ['Intensität (m/min)', (h) => h.metersPerMin, fmt.int],
    [`Top-Speed (${speed.label})`, (h) => h.maxSpeedKmh, speed.num],
    ['Sprints', (h) => h.sprints, fmt.int],
    ['Antritte', (h) => h.accelerations, fmt.int],
    ['Ø Puls (bpm)', (h) => h.avgHr ?? 0, fmt.int],
  ];
  return (
    <table className="table table-compact">
      <thead>
        <tr>
          <th />
          <th className="num">1. HZ</th>
          <th className="num">2. HZ</th>
          <th className="num">Δ</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([label, get, f]) => {
          const a = get(h1);
          const b = get(h2);
          const diff = Math.round(a ? ((b - a) / a) * 100 : 0);
          return (
            <tr key={label}>
              <td>{label}</td>
              <td className="num">{f(a)}</td>
              <td className="num">{f(b)}</td>
              <td className={`num delta ${diff < 0 ? 'down' : diff > 0 ? 'up' : ''}`}>
                {diff > 0 ? '+' : ''}
                {fmt.int(diff)} %
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
