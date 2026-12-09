import { useSyncExternalStore } from 'react';

// Einheit für Geschwindigkeiten. Intern rechnet BackTrack immer in km/h, umgerechnet wird nur bei der Anzeige.
// Die Wahl gilt für alle Seiten und bleibt im Browser gespeichert.

export type SpeedUnit = 'kmh' | 'ms' | 'mmin' | 'pace' | 'mph';

export const SPEED_UNITS: { id: SpeedUnit; label: string; hint: string }[] = [
  { id: 'kmh', label: 'km/h', hint: 'Kilometer pro Stunde' },
  { id: 'ms', label: 'm/s', hint: 'Meter pro Sekunde' },
  { id: 'mmin', label: 'm/min', hint: 'Meter pro Minute' },
  { id: 'pace', label: 'min/km', hint: 'Pace: Minuten pro Kilometer' },
  { id: 'mph', label: 'mph', hint: 'Meilen pro Stunde' },
];

const KEY = 'backtrack.speedUnit';
const listeners = new Set<() => void>();

function read(): SpeedUnit {
  try {
    const v = localStorage.getItem(KEY);
    if (SPEED_UNITS.some((u) => u.id === v)) return v as SpeedUnit;
  } catch {
    // ohne localStorage: Standard
  }
  return 'kmh';
}

let current = read();

export function setSpeedUnit(unit: SpeedUnit) {
  current = unit;
  try {
    localStorage.setItem(KEY, unit);
  } catch {
    // nur Komfort
  }
  listeners.forEach((l) => l());
}

// Langsamer als das gilt als Stehen, eine Pace wäre dann sinnlos groß.
const MIN_PACE_KMH = 1;

// km/h in die gewählte Einheit. Bei Pace: Minuten pro km, undefined beim Stehen.
export function convertSpeed(kmh: number, unit: SpeedUnit): number | undefined {
  switch (unit) {
    case 'kmh':
      return kmh;
    case 'ms':
      return kmh / 3.6;
    case 'mmin':
      return (kmh * 1000) / 60;
    case 'mph':
      return kmh / 1.609344;
    case 'pace':
      return kmh < MIN_PACE_KMH ? undefined : 60 / kmh;
  }
}

const num = (digits: number) => new Intl.NumberFormat('de-AT', { minimumFractionDigits: digits, maximumFractionDigits: digits });

// Pace als m:ss, z. B. 4:05.
export function formatPace(minPerKm: number) {
  let m = Math.floor(minPerKm);
  let s = Math.round((minPerKm - m) * 60);
  if (s === 60) {
    m += 1;
    s = 0;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

// Zahl ohne Einheit.
export function formatSpeed(kmh: number, unit: SpeedUnit): string {
  const v = convertSpeed(kmh, unit);
  if (v === undefined) return '–';
  if (unit === 'pace') return formatPace(v);
  return num(unit === 'mmin' ? 0 : unit === 'ms' ? 2 : 1).format(v);
}

export const speedLabel = (unit: SpeedUnit) => SPEED_UNITS.find((u) => u.id === unit)!.label;

export function useSpeedUnit() {
  const unit = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
  return {
    unit,
    label: speedLabel(unit),
    num: (kmh: number) => formatSpeed(kmh, unit), // nur die Zahl
    text: (kmh: number) => `${formatSpeed(kmh, unit)} ${speedLabel(unit)}`, // Zahl mit Einheit
    // Bereich einer Tempozone, z. B. "14–20 km/h" oder bei Pace "4:17–3:00 min/km".
    range: (from: number, to: number) => {
      const label = speedLabel(unit);
      if (to === Infinity) return `${unit === 'pace' ? '< ' : '> '}${formatSpeed(from, unit)} ${label}`;
      if (from === 0) return `${unit === 'pace' ? '> ' : '< '}${formatSpeed(to, unit)} ${label}`;
      return `${formatSpeed(from, unit)}–${formatSpeed(to, unit)} ${label}`;
    },
  };
}
