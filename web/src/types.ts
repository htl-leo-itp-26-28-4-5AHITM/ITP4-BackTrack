// Ein Messpunkt aus einer GPX-Datei (Uhr) bzw. später vom eigenen Tracker.
export interface TrackPoint {
  time: number; // Unix-Zeit in ms
  lat: number;
  lon: number;
  hr?: number; // Puls in bpm
  // Weitere Sensorwerte, sofern die Uhr sie liefert (FIT, TCX, GPX-Erweiterungen).
  ele?: number; // Höhe in m
  speed?: number; // Geschwindigkeit laut Uhr in m/s
  dist?: number; // zurückgelegte Strecke laut Uhr in m (kumuliert)
  cad?: number; // Schrittfrequenz/Kadenz in 1/min
  temp?: number; // Temperatur in °C
  power?: number; // Leistung in W
}

export type SourceFormat = 'gpx' | 'tcx' | 'fit' | 'json';

// Herkunft eines Tracks: Dateiformat, Sportart und Werte, die nur für die ganze Aktivität vorliegen.
export interface TrackSource {
  format: SourceFormat;
  fileName: string;
  sport?: string;
  device?: string;
  calories?: number; // kcal
  file?: Blob; // Originaldatei, wird beim Hochladen mitgespeichert
}

export interface Player {
  name: string;
  number?: number;
  position?: string;
  hrMax?: number; // persönlicher Maximalpuls für die Pulszonen
}

export interface Track {
  id: string;
  player: Player;
  points: TrackPoint[];
  source?: TrackSource;
}

export interface Summary {
  durationMin: number;
  distanceKm: number;
  metersPerMin: number;
  maxSpeedKmh: number;
  avgSpeedKmh: number;
  avgHr?: number;
  maxHr?: number;
  sprints: number;
  accelerations: number;
  decelerations: number;
}

// Ein Sprint: Abschnitt über der Sprintschwelle, mit Antritt (Beschleunigung) davor.
export interface SprintEvent {
  start: number; // Unix ms
  offsetMin: number; // Minute seit Beginn der Aufzeichnung
  durationS: number;
  distanceM: number;
  maxKmh: number;
  peakAccel: number; // höchste Beschleunigung in m/s² im Antritt bzw. Sprint
  avgHr?: number;
}

export interface Metrics extends Summary {
  sprintEvents: SprintEvent[];
  elevationGainM?: number; // Summe aller Anstiege, nur wenn die Uhr Höhe liefert
  halves: Summary[];
  speedZones: { label: string; range: string; meters: number }[];
  hrZones: { label: string; range: string; minutes: number }[];
  series: { minute: number; kmh: number | null; hr: number | null }[];
}
