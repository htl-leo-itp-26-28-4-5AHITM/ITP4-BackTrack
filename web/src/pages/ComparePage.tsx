import { useMemo, useState } from 'react';
import type { Metrics, Track } from '../types';
import { pointsInMinute } from '../lib/metrics';
import type { Pitch } from '../lib/geo';
import PitchHeatmap, { PitchContext } from '../components/PitchHeatmap';
import { CompareSpeedChart } from '../components/Charts';
import { fmt } from '../lib/format';
import { useSpeedUnit } from '../lib/units';

export interface Choice {
  id: string;
  label: string;
}

// Auswahl der Einheit (Spiel/Training) für eine Seite, damit Spieler aus verschiedenen Spielen verglichen werden können.
export interface EinheitPick {
  value: string;
  options: Choice[];
  onChange: (id: string) => void;
}

interface Props {
  a: Track;
  b: Track;
  metrics: Map<string, Metrics>; // muss Werte für a und b enthalten
  optionsA: Choice[]; // Auswahl links
  optionsB?: Choice[]; // Auswahl rechts, sonst wie links
  onChange: (a: string, b: string) => void;
  einheitA?: EinheitPick;
  einheitB?: EinheitPick;
  pitchA?: Pitch; // Platz der Einheit links, sonst aus dem Kontext bzw. den Daten
  pitchB?: Pitch;
  labelA?: string; // Einheit der Seite, wird bei unterschiedlichen Einheiten angezeigt
  labelB?: string;
}

type Row = [string, (m: Metrics) => number, (v: number) => string];

const rows = (speed: (kmh: number) => string): Row[] => [
  ['Strecke', (m) => m.distanceKm, (v) => `${fmt.km(v)} km`],
  ['Intensität', (m) => m.metersPerMin, (v) => `${fmt.int(v)} m/min`],
  ['Top-Speed', (m) => m.maxSpeedKmh, speed],
  ['Ø Tempo', (m) => m.avgSpeedKmh, speed],
  ['Sprints', (m) => m.sprints, fmt.int],
  ['Antritte', (m) => m.accelerations, fmt.int],
  ['Sprint-Strecke', (m) => m.speedZones[4].meters + m.speedZones[3].meters, (v) => `${fmt.int(v)} m`],
  ['Ø Puls', (m) => m.avgHr ?? 0, (v) => `${fmt.int(v)} bpm`],
  ['Max. Puls', (m) => m.maxHr ?? 0, (v) => `${fmt.int(v)} bpm`],
];

export default function ComparePage(props: Props) {
  const { a, b, metrics, optionsA, optionsB = optionsA, onChange, einheitA, einheitB } = props;
  const ma = metrics.get(a.id)!;
  const mb = metrics.get(b.id)!;
  const speed = useSpeedUnit();
  const labels = props.labelA !== props.labelB ? [props.labelA, props.labelB] : [];
  const name = (t: Track, i: number) => (labels[i] ? `${t.player.name} (${labels[i]})` : t.player.name);
  const nameA = name(a, 0);
  const nameB = name(b, 1);
  // Stabile Objekte, damit das Diagramm beim Mausbewegen nicht neu gezeichnet wird.
  const chartA = useMemo(() => ({ name: nameA, metrics: ma }), [nameA, ma]);
  const chartB = useMemo(() => ({ name: nameB, metrics: mb }), [nameB, mb]);
  // Minute unter der Maus im Tempo-Diagramm: diese Position leuchtet auf beiden Heatmaps grün.
  const [minute, setMinute] = useState<number | null>(null);
  const highlightA = useMemo(() => pointsInMinute(a, minute), [a, minute]);
  const highlightB = useMemo(() => pointsInMinute(b, minute), [b, minute]);

  return (
    <div className="page">
      <section className="versus">
        <PlayerPick id="compare-a" track={a} options={optionsA} einheit={einheitA} side="a" onChange={(id) => onChange(id, b.id)} />
        <span className="vs">vs</span>
        <PlayerPick id="compare-b" track={b} options={optionsB} einheit={einheitB} side="b" onChange={(id) => onChange(a.id, id)} />
      </section>

      <section className="panel">
        <header className="panel-head">
          <h2>Kennzahlen</h2>
        </header>
        <ul className="duel">
          {rows(speed.text).map(([label, get, f]) => {
            const va = get(ma);
            const vb = get(mb);
            const max = Math.max(va, vb) || 1;
            return (
              <li key={label}>
                <span className={`duel-val ${va > vb ? 'lead' : ''}`}>{f(va)}</span>
                <div className="duel-bar duel-a">
                  <div style={{ width: `${(va / max) * 100}%` }} />
                </div>
                <span className="duel-label">{label}</span>
                <div className="duel-bar duel-b">
                  <div style={{ width: `${(vb / max) * 100}%` }} />
                </div>
                <span className={`duel-val ${vb > va ? 'lead' : ''}`}>{f(vb)}</span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="panel">
        <header className="panel-head">
          <h2>Tempo pro Minute</h2>
          <p className="legend">
            <span className="key key-accent" /> {nameA} <span className="key key-second" /> {nameB}
          </p>
        </header>
        <CompareSpeedChart unit={speed.unit} a={chartA} b={chartB} onMinute={setMinute} />
      </section>

      <div className="grid-2">
        {[a, b].map((t, i) => (
          <section className="panel" key={`${t.id}-${i}`}>
            <header className="panel-head">
              <h2>
                <span className={`key ${i === 0 ? 'key-accent' : 'key-second'}`} /> {t.player.name}
              </h2>
              <p className="muted small">
                {minute !== null && (i === 0 ? highlightA : highlightB)?.length ? (
                  <>
                    <span className="key key-marker" /> Minute {minute}'
                  </>
                ) : (
                  labels[i]
                )}
              </p>
            </header>
            <SidePitch pitch={i === 0 ? props.pitchA : props.pitchB}>
              <PitchHeatmap tracks={[t]} highlight={i === 0 ? highlightA : highlightB} />
            </SidePitch>
          </section>
        ))}
      </div>
    </div>
  );
}

// Eigener Platz pro Seite, wenn die beiden Spieler aus verschiedenen Einheiten kommen.
function SidePitch({ pitch, children }: { pitch?: Pitch; children: React.ReactNode }) {
  return pitch ? <PitchContext.Provider value={pitch}>{children}</PitchContext.Provider> : <>{children}</>;
}

function PlayerPick(props: {
  id: string;
  track: Track;
  options: Choice[];
  einheit?: EinheitPick;
  side: 'a' | 'b';
  onChange: (id: string) => void;
}) {
  const t = props.track;
  const e = props.einheit;
  return (
    <div className={`pick pick-${props.side}`}>
      <span className="jersey">{t.player.number ?? '–'}</span>
      <div className="pick-body">
        <label htmlFor={props.id} className="muted small">
          {t.player.position ?? t.player.name}
        </label>
        <select id={props.id} value={t.id} onChange={(ev) => props.onChange(ev.target.value)}>
          {props.options.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
        {e && (
          <select
            className="pick-einheit"
            aria-label={`Einheit ${props.side === 'a' ? 'links' : 'rechts'}`}
            value={e.value}
            onChange={(ev) => e.onChange(ev.target.value)}
          >
            {e.options.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}
