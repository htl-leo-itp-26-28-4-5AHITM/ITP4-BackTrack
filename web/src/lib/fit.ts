import type { Player, Track, TrackPoint } from '../types';
import { trackId } from './slug';

// FIT-Dateien (Garmin, Wahoo, Coros, Suunto ...) lesen und schreiben, ohne Bibliothek.
// Aufbau laut Garmin FIT SDK: Header, Definitions- und Datennachrichten, CRC-16 am Ende.
// Gelesen werden "record" (Messpunkte), "session" (Sportart, Kalorien) und "file_id" (Gerät).

const FIT_EPOCH_S = 631_065_600; // 1989-12-31T00:00:00Z in Unix-Sekunden
const SEMICIRCLE = 180 / 2 ** 31;

const MSG = { fileId: 0, session: 18, lap: 19, record: 20, event: 21, activity: 34 } as const;

// Basistypen: Größe in Bytes, Lesefunktion, Ungültig-Wert.
interface BaseType {
  size: number;
  read: (v: DataView, o: number, le: boolean) => number | bigint;
  invalid: number | bigint | null;
}
const BASE: Record<number, BaseType> = {
  0x00: { size: 1, read: (v, o) => v.getUint8(o), invalid: 0xff }, // enum
  0x01: { size: 1, read: (v, o) => v.getInt8(o), invalid: 0x7f },
  0x02: { size: 1, read: (v, o) => v.getUint8(o), invalid: 0xff },
  0x83: { size: 2, read: (v, o, le) => v.getInt16(o, le), invalid: 0x7fff },
  0x84: { size: 2, read: (v, o, le) => v.getUint16(o, le), invalid: 0xffff },
  0x85: { size: 4, read: (v, o, le) => v.getInt32(o, le), invalid: 0x7fffffff },
  0x86: { size: 4, read: (v, o, le) => v.getUint32(o, le), invalid: 0xffffffff },
  0x07: { size: 1, read: (v, o) => v.getUint8(o), invalid: null }, // string
  0x88: { size: 4, read: (v, o, le) => v.getFloat32(o, le), invalid: null },
  0x89: { size: 8, read: (v, o, le) => v.getFloat64(o, le), invalid: null },
  0x0a: { size: 1, read: (v, o) => v.getUint8(o), invalid: 0 },
  0x8b: { size: 2, read: (v, o, le) => v.getUint16(o, le), invalid: 0 },
  0x8c: { size: 4, read: (v, o, le) => v.getUint32(o, le), invalid: 0 },
  0x0d: { size: 1, read: (v, o) => v.getUint8(o), invalid: 0xff }, // byte
  0x8e: { size: 8, read: (v, o, le) => v.getBigInt64(o, le), invalid: 0x7fffffffffffffffn },
  0x8f: { size: 8, read: (v, o, le) => v.getBigUint64(o, le), invalid: 0xffffffffffffffffn },
  0x90: { size: 8, read: (v, o, le) => v.getBigUint64(o, le), invalid: 0n },
};

// Sportarten (Auszug aus dem FIT-Profil).
export const FIT_SPORTS: Record<number, string> = {
  0: 'generic',
  1: 'running',
  2: 'cycling',
  4: 'fitness_equipment',
  5: 'swimming',
  6: 'basketball',
  7: 'soccer',
  8: 'tennis',
  9: 'american_football',
  10: 'training',
  11: 'walking',
  17: 'hiking',
  64: 'racket',
};

const MANUFACTURERS: Record<number, string> = { 1: 'Garmin', 23: 'Suunto', 32: 'Wahoo', 255: 'Development', 294: 'Coros' };

// ---------- CRC ----------

const CRC_TABLE = [
  0x0000, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401, 0xa001, 0x6c00, 0x7800, 0xb401, 0x5000, 0x9c01, 0x8801, 0x4400,
];

export function fitCrc(bytes: Uint8Array, start = 0, end = bytes.length, crc = 0): number {
  for (let i = start; i < end; i++) {
    const b = bytes[i];
    let tmp = CRC_TABLE[crc & 0xf];
    crc = ((crc >> 4) & 0x0fff) ^ tmp ^ CRC_TABLE[b & 0xf];
    tmp = CRC_TABLE[crc & 0xf];
    crc = ((crc >> 4) & 0x0fff) ^ tmp ^ CRC_TABLE[(b >> 4) & 0xf];
  }
  return crc;
}

// ---------- Lesen ----------

interface FieldDef {
  num: number;
  size: number;
  type: number;
}
interface Definition {
  global: number;
  le: boolean;
  fields: FieldDef[];
  devSize: number;
}

export type FitMessage = { global: number; fields: Map<number, number | string> };

/** Zerlegt eine FIT-Datei in Nachrichten. Ungültige Werte (Sensor fehlt) werden weggelassen. */
export function decodeFit(data: ArrayBuffer | Uint8Array): FitMessage[] {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 12) throw new Error('Datei zu kurz für FIT.');
  const headerSize = bytes[0];
  if ((headerSize !== 12 && headerSize !== 14) || String.fromCharCode(...bytes.subarray(8, 12)) !== '.FIT') {
    throw new Error('Keine gültige FIT-Datei.');
  }
  const dataSize = view.getUint32(4, true);
  const end = headerSize + dataSize;
  if (end + 2 > bytes.length) throw new Error('FIT-Datei ist unvollständig.');
  if (fitCrc(bytes, 0, end) !== view.getUint16(end, true)) throw new Error('FIT-Datei ist beschädigt (Prüfsumme falsch).');

  const defs = new Map<number, Definition>();
  const messages: FitMessage[] = [];
  const text = new TextDecoder();
  let lastTimestamp = 0;
  let pos = headerSize;

  while (pos < end) {
    const header = bytes[pos++];
    let local: number;
    let compressedOffset: number | undefined;

    if (header & 0x80) {
      // Komprimierter Zeitstempel: Datennachricht mit 5-Bit-Zeitversatz.
      local = (header >> 5) & 0x03;
      compressedOffset = header & 0x1f;
    } else {
      local = header & 0x0f;
      if (header & 0x40) {
        const le = bytes[pos + 1] === 0;
        const global = view.getUint16(pos + 2, le);
        const count = bytes[pos + 4];
        pos += 5;
        const fields: FieldDef[] = [];
        for (let i = 0; i < count; i++, pos += 3) fields.push({ num: bytes[pos], size: bytes[pos + 1], type: bytes[pos + 2] });
        let devSize = 0;
        if (header & 0x20) {
          const devCount = bytes[pos++];
          for (let i = 0; i < devCount; i++, pos += 3) devSize += bytes[pos + 1];
        }
        defs.set(local, { global, le, fields, devSize });
        continue;
      }
    }

    const def = defs.get(local);
    if (!def) throw new Error('FIT-Datei ist beschädigt (Datennachricht ohne Definition).');
    const fields = new Map<number, number | string>();
    for (const f of def.fields) {
      const base = BASE[f.type];
      if (base && f.type === 0x07) {
        const raw = bytes.subarray(pos, pos + f.size);
        const zero = raw.indexOf(0);
        const s = text.decode(zero < 0 ? raw : raw.subarray(0, zero));
        if (s) fields.set(f.num, s);
      } else if (base && f.size === base.size) {
        const v = base.read(view, pos, def.le);
        if (v !== base.invalid && !(typeof v === 'number' && Number.isNaN(v))) fields.set(f.num, Number(v));
      }
      // Arrays und unbekannte Typen werden übersprungen.
      pos += f.size;
    }
    pos += def.devSize;

    if (fields.has(253)) lastTimestamp = fields.get(253) as number;
    else if (compressedOffset !== undefined) {
      let ts = (lastTimestamp & ~0x1f) + compressedOffset;
      if (compressedOffset < (lastTimestamp & 0x1f)) ts += 0x20;
      lastTimestamp = ts;
      fields.set(253, ts);
    }
    messages.push({ global: def.global, fields });
  }
  return messages;
}

const num = (m: FitMessage, field: number) => {
  const v = m.fields.get(field);
  return typeof v === 'number' ? v : undefined;
};

/** Liest eine FIT-Aktivität als Track. Messpunkte ohne GPS-Position werden ausgelassen. */
export function parseFit(data: ArrayBuffer | Uint8Array, fileName: string, player?: Player): Track {
  const messages = decodeFit(data);
  const points: TrackPoint[] = [];

  for (const m of messages) {
    if (m.global !== MSG.record) continue;
    const ts = num(m, 253);
    const lat = num(m, 0);
    const lon = num(m, 1);
    if (ts === undefined || lat === undefined || lon === undefined) continue;
    const p: TrackPoint = { time: (ts + FIT_EPOCH_S) * 1000, lat: lat * SEMICIRCLE, lon: lon * SEMICIRCLE };
    const ele = num(m, 78) ?? num(m, 2);
    if (ele !== undefined) p.ele = ele / 5 - 500;
    const hr = num(m, 3);
    if (hr !== undefined) p.hr = hr;
    const cad = num(m, 4);
    if (cad !== undefined) p.cad = cad;
    const dist = num(m, 5);
    if (dist !== undefined) p.dist = dist / 100;
    const speed = num(m, 73) ?? num(m, 6);
    if (speed !== undefined) p.speed = speed / 1000;
    const power = num(m, 7);
    if (power !== undefined) p.power = power;
    const temp = num(m, 13);
    if (temp !== undefined) p.temp = temp;
    points.push(p);
  }

  if (points.length < 2) {
    const hasRecords = messages.some((m) => m.global === MSG.record);
    throw new Error(
      hasRecords
        ? `${fileName} enthält keine GPS-Daten: Die Uhr hatte beim Aufzeichnen keinen GPS-Empfang (z. B. drinnen). ` +
            'Draußen starten und warten, bis die Uhr „GPS bereit“ anzeigt.'
        : `${fileName} enthält zu wenige Messpunkte.`,
    );
  }
  points.sort((a, b) => a.time - b.time);

  const session = messages.find((m) => m.global === MSG.session);
  const fileId = messages.find((m) => m.global === MSG.fileId);
  const sport = session && num(session, 5);
  const manufacturer = fileId && num(fileId, 1);
  const calories = session && num(session, 11);
  const name = fileName.replace(/\.fit$/i, '');

  return {
    id: trackId(name, points[0].time),
    player: player ?? { name },
    points,
    source: {
      format: 'fit',
      fileName,
      sport: sport !== undefined ? (FIT_SPORTS[sport] ?? `sport_${sport}`) : undefined,
      device: manufacturer !== undefined ? (MANUFACTURERS[manufacturer] ?? `Hersteller ${manufacturer}`) : undefined,
      calories,
    },
  };
}

// ---------- Schreiben ----------

type Field = [num: number, type: number, value: number | undefined];

class FitWriter {
  private chunks: number[] = [];
  private defined = new Map<number, string>();

  // Definition nur schreiben, wenn sich die Feldliste für diese lokale Nummer ändert.
  message(local: number, global: number, fields: Field[]) {
    const key = `${global}:${fields.map(([n, t]) => `${n}/${t}`).join(',')}`;
    if (this.defined.get(local) !== key) {
      this.chunks.push(0x40 | local, 0, 0, global & 0xff, global >> 8, fields.length);
      for (const [n, t] of fields) this.chunks.push(n, BASE[t].size, t);
      this.defined.set(local, key);
    }
    this.chunks.push(local);
    for (const [, t, value] of fields) this.value(t, value);
  }

  private value(type: number, value: number | undefined) {
    const base = BASE[type];
    const buf = new DataView(new ArrayBuffer(base.size));
    const v = value === undefined || !Number.isFinite(value) ? Number(base.invalid) : Math.round(value);
    if (base.size === 1) buf.setUint8(0, v & 0xff);
    else if (type === 0x83) buf.setInt16(0, v, true);
    else if (base.size === 2) buf.setUint16(0, v, true);
    else if (type === 0x85) buf.setInt32(0, v, true);
    else buf.setUint32(0, v >>> 0, true);
    for (let i = 0; i < base.size; i++) this.chunks.push(buf.getUint8(i));
  }

  finish(): Uint8Array {
    const header = new Uint8Array(14);
    const hv = new DataView(header.buffer);
    header[0] = 14;
    header[1] = 0x20; // Protokoll 2.0
    hv.setUint16(2, 2132, true); // Profilversion 21.32
    hv.setUint32(4, this.chunks.length, true);
    header.set([0x2e, 0x46, 0x49, 0x54], 8); // ".FIT"
    hv.setUint16(12, fitCrc(header, 0, 12), true);

    const out = new Uint8Array(14 + this.chunks.length + 2);
    out.set(header);
    out.set(this.chunks, 14);
    const crc = fitCrc(out, 0, out.length - 2);
    out[out.length - 2] = crc & 0xff;
    out[out.length - 1] = crc >> 8;
    return out;
  }
}

const SPORT_IDS = Object.fromEntries(Object.entries(FIT_SPORTS).map(([k, v]) => [v, Number(k)]));
const fitTime = (ms: number) => Math.round(ms / 1000) - FIT_EPOCH_S;
const U8 = 0x02;
const S8 = 0x01;
const U16 = 0x84;
const S32 = 0x85;
const U32 = 0x86;
const ENUM = 0x00;

/**
 * Schreibt einen Track als FIT-Aktivität (file_id, records, lap, session, activity),
 * die sich z. B. in Garmin Connect hochladen lässt.
 */
export function encodeFit(track: Track, distances?: number[]): Uint8Array {
  const pts = track.points;
  const w = new FitWriter();
  const first = pts[0].time;
  const last = pts[pts.length - 1].time;
  const totalDist = distances?.[distances.length - 1] ?? pts[pts.length - 1].dist;
  const sport = SPORT_IDS[track.source?.sport ?? 'soccer'] ?? 0;

  w.message(0, MSG.fileId, [
    [0, ENUM, 4], // Typ: Aktivität
    [1, U16, 255], // Hersteller: Development
    [2, U16, 0],
    [4, U32, fitTime(first)],
  ]);
  w.message(2, MSG.event, [
    [253, U32, fitTime(first)],
    [0, ENUM, 0], // timer
    [1, ENUM, 0], // start
  ]);

  pts.forEach((p, i) => {
    const dist = distances?.[i] ?? p.dist;
    w.message(1, MSG.record, [
      [253, U32, fitTime(p.time)],
      [0, S32, p.lat / SEMICIRCLE],
      [1, S32, p.lon / SEMICIRCLE],
      [78, U32, p.ele !== undefined ? (p.ele + 500) * 5 : undefined],
      [3, U8, p.hr],
      [4, U8, p.cad],
      [5, U32, dist !== undefined ? dist * 100 : undefined],
      [73, U32, p.speed !== undefined ? p.speed * 1000 : undefined],
      [7, U16, p.power],
      [13, S8, p.temp],
    ]);
  });

  const elapsed = last - first; // Skala 1000 auf Sekunden = Millisekunden
  w.message(2, MSG.event, [
    [253, U32, fitTime(last)],
    [0, ENUM, 0],
    [1, ENUM, 4], // stop_all
  ]);
  w.message(3, MSG.lap, [
    [253, U32, fitTime(last)],
    [2, U32, fitTime(first)],
    [7, U32, elapsed],
    [8, U32, elapsed],
    [9, U32, totalDist !== undefined ? totalDist * 100 : undefined],
    [0, ENUM, 9], // lap
    [1, ENUM, 1], // stop
  ]);
  w.message(4, MSG.session, [
    [253, U32, fitTime(last)],
    [2, U32, fitTime(first)],
    [7, U32, elapsed],
    [8, U32, elapsed],
    [9, U32, totalDist !== undefined ? totalDist * 100 : undefined],
    [5, ENUM, sport],
    [11, U16, track.source?.calories],
    [0, ENUM, 8], // session
    [1, ENUM, 1], // stop
    [25, U16, 0], // first_lap_index
    [26, U16, 1], // num_laps
  ]);
  w.message(5, MSG.activity, [
    [253, U32, fitTime(last)],
    [0, U32, elapsed],
    [1, U16, 1], // num_sessions
    [2, ENUM, 0], // manual
    [3, ENUM, 26], // activity
    [4, ENUM, 1], // stop
  ]);
  return w.finish();
}
