// Testdaten: Spiel am Sportplatz der Union Pucking (Parkstraße 15, 4055 Pucking), 12.12.2026, Anpfiff 10:10.
// 11 Spieler im 4-4-2, 2 × 45 min mit 15 min Pause, 1 Hz. Gemischte Uhren wie im echten Team:
// FIT (Garmin, mit Höhe, Kadenz, Temperatur, Tempo), TCX und GPX, einer ohne Pulsgurt.
// Platz laut OpenStreetMap (Weg 46338786): ca. 99,5 × 69,2 m, Längsachse Nord–Süd.
//
// Aufruf: npm run samples:spiel  →  public/samples/spiel-pucking-2026-12-12.zip
import { writeFileSync } from 'node:fs';
import { crc32, deflateRawSync } from 'node:zlib';
import type { Track, TrackPoint } from '../src/types';
import { encodeFit } from '../src/lib/fit';
import { cumulativeDistance, toGpx, toTcx } from '../src/lib/export';

type LatLon = [number, number];

// Ecken in der Reihenfolge der Platzvermessung (Spiele-Seite): 1 + 2 an Tor A (Nord), 3 gegenüber von 2, 4 gegenüber von 1.
export const CORNERS: LatLon[] = [
  [48.1960182, 14.1980051], // Ecke 1, Nordwest
  [48.1960514, 14.1989368], // Ecke 2, Nordost
  [48.1951576, 14.1990084], // Ecke 3, Südost
  [48.1951244, 14.1980768], // Ecke 4, Südwest
];

const KICKOFF = Date.parse('2026-12-12T10:10:00+01:00');
const HALF_S = 45 * 60;
const BREAK_S = 15 * 60;
const ELEVATION_M = 291; // Pucking liegt auf ca. 290 m
const TEMP_C = 2; // Dezember-Vormittag

type Format = 'fit' | 'tcx' | 'gpx';
interface PlayerDef {
  name: string;
  number: number;
  position: string;
  hrMax: number;
  format: Format;
  hr: boolean;
  // Aufenthaltszone als Anteil von Länge (0 = eigenes Tor) und Breite, in der 1. Halbzeit
  zone: { x: [number, number]; y: [number, number] };
  pace: number;
}

const PLAYERS: PlayerDef[] = [
  { name: 'Florian Leitner', number: 1, position: 'Tor', hrMax: 188, format: 'fit', hr: true, zone: { x: [0.01, 0.14], y: [0.32, 0.68] }, pace: 0.45 },
  { name: 'Matthias Gruber', number: 2, position: 'Rechtsverteidigung', hrMax: 197, format: 'fit', hr: true, zone: { x: [0.08, 0.62], y: [0.03, 0.3] }, pace: 1.0 },
  { name: 'Stefan Pichler', number: 4, position: 'Innenverteidigung', hrMax: 190, format: 'tcx', hr: true, zone: { x: [0.06, 0.45], y: [0.25, 0.52] }, pace: 0.85 },
  { name: 'Andreas Hofer', number: 5, position: 'Innenverteidigung', hrMax: 193, format: 'gpx', hr: true, zone: { x: [0.06, 0.45], y: [0.48, 0.75] }, pace: 0.86 },
  { name: 'Lukas Eder', number: 3, position: 'Linksverteidigung', hrMax: 199, format: 'fit', hr: true, zone: { x: [0.08, 0.62], y: [0.7, 0.97] }, pace: 1.0 },
  { name: 'Tobias Moser', number: 7, position: 'Rechtes Mittelfeld', hrMax: 202, format: 'tcx', hr: true, zone: { x: [0.3, 0.88], y: [0.03, 0.3] }, pace: 1.06 },
  { name: 'Simon Wimmer', number: 6, position: 'Zentrales Mittelfeld', hrMax: 195, format: 'fit', hr: true, zone: { x: [0.22, 0.75], y: [0.25, 0.55] }, pace: 1.0 },
  { name: 'Daniel Huemer', number: 8, position: 'Zentrales Mittelfeld', hrMax: 198, format: 'gpx', hr: false, zone: { x: [0.25, 0.78], y: [0.45, 0.75] }, pace: 1.02 },
  { name: 'Patrick Aigner', number: 11, position: 'Linkes Mittelfeld', hrMax: 203, format: 'tcx', hr: true, zone: { x: [0.3, 0.88], y: [0.7, 0.97] }, pace: 1.05 },
  { name: 'Michael Reiter', number: 9, position: 'Sturm', hrMax: 201, format: 'fit', hr: true, zone: { x: [0.55, 0.97], y: [0.25, 0.6] }, pace: 1.03 },
  { name: 'Julian Steiner', number: 10, position: 'Sturm', hrMax: 200, format: 'gpx', hr: true, zone: { x: [0.52, 0.96], y: [0.4, 0.75] }, pace: 1.04 },
];

const R = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;
const origin = CORNERS[0];
const local = ([lat, lon]: LatLon) => ({ e: rad(lon - origin[1]) * Math.cos(rad(origin[0])) * R, n: rad(lat - origin[0]) * R });
const [c1, c2, c3, c4] = CORNERS.map(local);

// (u, v) in 0..1: u entlang der Länge von Tor A (Nord) nach Tor B, v quer von Ecke 1 nach Ecke 2. Bilinear über die vier Ecken.
function toLatLon(u: number, v: number): LatLon {
  const e = (1 - u) * ((1 - v) * c1.e + v * c2.e) + u * ((1 - v) * c4.e + v * c3.e);
  const n = (1 - u) * ((1 - v) * c1.n + v * c2.n) + u * ((1 - v) * c4.n + v * c3.n);
  return [origin[0] + (n / R) * (180 / Math.PI), origin[1] + (e / (R * Math.cos(rad(origin[0])))) * (180 / Math.PI)];
}
const LENGTH_M = Math.hypot(c4.e - c1.e, c4.n - c1.n);
const WIDTH_M = Math.hypot(c2.e - c1.e, c2.n - c1.n);

function rng(seed: number) {
  let s = seed * 9301 + 49297;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

const SPEEDS_KMH = [0, 5, 9, 14, 20, 27];
const SPEED_WEIGHTS = [0.1, 0.3, 0.28, 0.18, 0.09, 0.05];

function pickSpeed(rand: () => number, pace: number, fatigue: number) {
  let r = rand();
  for (let i = 0; i < SPEEDS_KMH.length; i++) {
    if ((r -= SPEED_WEIGHTS[i]) <= 0) return SPEEDS_KMH[i] * pace * fatigue * (0.9 + rand() * 0.2);
  }
  return SPEEDS_KMH[1];
}

function generate(p: PlayerDef): Track {
  const rand = rng(p.number * 31 + 7);
  // Position in Metern im Spielfeld (x entlang, y quer), Zone in der 2. Halbzeit gespiegelt (Seitenwechsel).
  const inZone = (half: number) => {
    const x = (p.zone.x[0] + rand() * (p.zone.x[1] - p.zone.x[0])) * LENGTH_M;
    const y = (p.zone.y[0] + rand() * (p.zone.y[1] - p.zone.y[0])) * WIDTH_M;
    return half === 0 ? { x, y } : { x: LENGTH_M - x, y: WIDTH_M - y };
  };
  const points: TrackPoint[] = [];
  let ele = ELEVATION_M;

  for (const [half, offset] of [
    [0, 0],
    [1, HALF_S + BREAK_S],
  ]) {
    let pos = inZone(half);
    let target = inZone(half);
    let speed = 0;
    let wanted = pickSpeed(rand, p.pace, 1) / 3.6;
    let hr = 0.62 * p.hrMax;

    for (let t = 0; t < HALF_S; t++) {
      const fatigue = 1 - 0.05 * half - 0.05 * (t / HALF_S);
      const dx = target.x - pos.x;
      const dy = target.y - pos.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 1.5 || rand() < 0.05) {
        target = inZone(half);
        wanted = pickSpeed(rand, p.pace, fatigue) / 3.6;
      }
      speed += Math.max(-4, Math.min(3.5, wanted - speed)); // max. 3,5 m/s² Antritt, 4 m/s² Abstoppen
      if (dist > 0.01) {
        const step = Math.min(speed, dist);
        pos = { x: pos.x + (dx / dist) * step, y: pos.y + (dy / dist) * step };
      }
      const hrTarget = Math.min(0.97 * p.hrMax, 0.62 * p.hrMax + speed * 3.6 * 0.016 * p.hrMax);
      hr += (hrTarget - hr) * 0.04 + (rand() - 0.5) * 1.5;
      ele += (ELEVATION_M - ele) * 0.05 + (rand() - 0.5) * 0.3; // barometrisches Rauschen

      const gpsNoise = 0.8;
      const u = Math.min(1.02, Math.max(-0.02, (pos.x + (rand() - 0.5) * gpsNoise) / LENGTH_M));
      const v = Math.min(1.02, Math.max(-0.02, (pos.y + (rand() - 0.5) * gpsNoise) / WIDTH_M));
      const [lat, lon] = toLatLon(u, v);
      const point: TrackPoint = { time: KICKOFF + (offset + t) * 1000, lat, lon };
      if (p.hr) point.hr = Math.round(hr);
      point.ele = Math.round(ele * 10) / 10;
      if (p.format !== 'gpx') {
        point.speed = Math.round(speed * 1000) / 1000;
        point.cad = speed < 0.5 ? 0 : Math.min(95, Math.round(55 + speed * 6));
      }
      if (p.format === 'fit') point.temp = TEMP_C + (rand() < 0.1 ? 1 : 0);
      points.push(point);
    }
  }
  return {
    id: String(p.number),
    player: { name: p.name, number: p.number, position: p.position, hrMax: p.hrMax },
    points,
    source: { format: p.format, fileName: '', sport: 'soccer', calories: undefined },
  };
}

// ---------- ZIP schreiben (Deflate) ----------

function zip(files: { name: string; data: Uint8Array }[]): Uint8Array {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  const dosTime = 0x5000; // 10:00
  const dosDate = ((2026 - 1980) << 9) | (12 << 5) | 12;
  for (const f of files) {
    const name = Buffer.from(f.name, 'utf8');
    const comp = deflateRawSync(f.data, { level: 9 });
    const crc = crc32(f.data);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(0x0800, 6); // UTF-8-Namen
    head.writeUInt16LE(8, 8);
    head.writeUInt16LE(dosTime, 10);
    head.writeUInt16LE(dosDate, 12);
    head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(comp.length, 18);
    head.writeUInt32LE(f.data.length, 22);
    head.writeUInt16LE(name.length, 26);
    local.push(head, name, comp);

    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0);
    dir.writeUInt16LE(20, 4);
    dir.writeUInt16LE(20, 6);
    dir.writeUInt16LE(0x0800, 8);
    dir.writeUInt16LE(8, 10);
    dir.writeUInt16LE(dosTime, 12);
    dir.writeUInt16LE(dosDate, 14);
    dir.writeUInt32LE(crc, 16);
    dir.writeUInt32LE(comp.length, 20);
    dir.writeUInt32LE(f.data.length, 24);
    dir.writeUInt16LE(name.length, 28);
    dir.writeUInt32LE(offset, 42);
    central.push(dir, name);
    offset += 30 + name.length + comp.length;
  }
  const dirSize = central.reduce((s, b) => s + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(dirSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, ...central, end]);
}

// ---------- Ausgabe ----------

const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const files: { name: string; data: Uint8Array }[] = [];
const players: { file: string; name: string; number: number; position: string; hrMax: number }[] = [];

for (const def of PLAYERS) {
  const track = generate(def);
  const file = `${slug(def.name.split(' ')[1])}-${def.number}.${def.format}`;
  const data =
    def.format === 'fit'
      ? encodeFit(track, cumulativeDistance(track.points))
      : new TextEncoder().encode(def.format === 'tcx' ? toTcx(track) : toGpx(track));
  files.push({ name: file, data });
  players.push({ file, name: def.name, number: def.number, position: def.position, hrMax: def.hrMax });
  console.log(`${file}: ${track.points.length} Punkte`);
}

const index = {
  session: { title: 'Spiel Union Pucking', kind: 'Spiel', place: 'Sportplatz Union Pucking, Parkstraße 15, 4055 Pucking' },
  pitch: { corners: CORNERS, source: 'OpenStreetMap, Weg 46338786', lengthM: Math.round(LENGTH_M * 10) / 10, widthM: Math.round(WIDTH_M * 10) / 10 },
  players,
};
files.push({ name: 'index.json', data: new TextEncoder().encode(JSON.stringify(index, null, 2) + '\n') });

const out = new URL('../public/samples/spiel-pucking-2026-12-12.zip', import.meta.url);
writeFileSync(out, zip(files));
console.log(`public/samples/spiel-pucking-2026-12-12.zip (${files.length} Dateien, Platz ${LENGTH_M.toFixed(1)} × ${WIDTH_M.toFixed(1)} m)`);
