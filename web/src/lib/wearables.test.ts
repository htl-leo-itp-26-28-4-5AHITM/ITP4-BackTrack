import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Track, TrackPoint } from '../types';
import { decodeFit, encodeFit, fitCrc, parseFit } from './fit';
import { parseGpx } from './gpx';
import { parseTcx } from './tcx';
import { cumulativeDistance, exportTrack, parseTrackJson, toGpx, toJson, toTcx } from './export';
import { mergeHeartRate, parseAppleDate, parseAppleHeartRate } from './apple';
import { dedupe, fingerprint, fingerprintOf, importFiles, parseFingerprint, sameActivity } from './import';
import { pack, unpack } from './db';
import { computeMetrics, elevationGain } from './metrics';

beforeAll(() => {
  // GPX/TCX werden im Browser mit DOMParser gelesen, in Node kommt er von jsdom.
  globalThis.DOMParser = new JSDOM().window.DOMParser;
});

const START = Date.UTC(2026, 10, 14, 16, 30, 0);

// 60 s mit 1 Hz: lockeres Traben, dann ein Sprint mit ~27 km/h, dann wieder traben.
function sampleTrack(full = true): Track {
  const points: TrackPoint[] = [];
  let lat = 48.268;
  const lon = 14.253;
  for (let i = 0; i < 60; i++) {
    const kmh = i >= 30 && i < 36 ? 27 : 8;
    if (i > 0) lat += kmh / 3.6 / 111_195;
    const p: TrackPoint = { time: START + i * 1000, lat, lon };
    if (full) {
      Object.assign(p, {
        hr: 120 + i,
        ele: 280 + (i < 30 ? i * 0.2 : 6 - (i - 30) * 0.1),
        cad: 80 + (i % 5),
        temp: i < 30 ? 14 : -2,
        speed: kmh / 3.6,
        power: 200 + i,
      });
    }
    points.push(p);
  }
  return {
    id: 'sample',
    player: { name: 'David Huber' },
    points,
    source: { format: 'gpx', fileName: 'x.gpx', sport: 'soccer', calories: 512 },
  };
}

describe('FIT', () => {
  it('round-trips all sensor values through encode and decode', () => {
    const track = sampleTrack();
    const bytes = encodeFit(track, cumulativeDistance(track.points));
    const back = parseFit(bytes, 'huber.fit');

    expect(back.points).toHaveLength(60);
    expect(back.source).toMatchObject({ format: 'fit', sport: 'soccer', calories: 512, device: 'Development' });
    back.points.forEach((p, i) => {
      const o = track.points[i];
      expect(p.time).toBe(o.time);
      expect(p.lat).toBeCloseTo(o.lat, 6);
      expect(p.lon).toBeCloseTo(o.lon, 6);
      expect(p.hr).toBe(o.hr);
      expect(Math.abs(p.ele! - o.ele!)).toBeLessThanOrEqual(0.1 + 1e-9); // FIT-Auflösung 0,2 m
      expect(p.cad).toBe(o.cad);
      expect(p.temp).toBe(o.temp);
      expect(p.speed).toBeCloseTo(o.speed!, 3);
      expect(p.power).toBe(o.power);
      expect(p.dist).toBeGreaterThanOrEqual(0);
    });
  });

  it('keeps missing sensor values undefined', () => {
    const back = parseFit(encodeFit(sampleTrack(false)), 'plain.fit');
    const p = back.points[10];
    expect(Object.keys(p).sort()).toEqual(['lat', 'lon', 'time']);
  });

  it('writes a complete activity (file_id, records, lap, session, activity)', () => {
    const globals = new Set(decodeFit(encodeFit(sampleTrack())).map((m) => m.global));
    for (const g of [0, 18, 19, 20, 21, 34]) expect(globals.has(g)).toBe(true);
  });

  it('rejects corrupted and foreign files', () => {
    const bytes = encodeFit(sampleTrack());
    const broken = bytes.slice();
    broken[100] ^= 0xff;
    expect(() => parseFit(broken, 'x.fit')).toThrow(/Prüfsumme/);
    expect(() => parseFit(new TextEncoder().encode('<gpx></gpx> not a fit file'), 'x.fit')).toThrow(/FIT/);
  });

  it('reports activities without GPS', () => {
    const indoor = sampleTrack();
    const bytes = encodeFit({ ...indoor, points: indoor.points.map((p) => ({ ...p, lat: NaN, lon: NaN })) });
    expect(() => parseFit(bytes, 'indoor.fit')).toThrow(/keine GPS-Daten/);
  });

  it('decodes compressed timestamp headers', () => {
    // Definition: record mit timestamp, lat, lon (lokal 0) und record nur mit lat/lon (lokal 1).
    const ts = 1_100_000_000; // FIT-Zeit
    const body: number[] = [];
    const u32 = (v: number) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff];
    body.push(0x40, 0, 0, 20, 0, 3, 253, 4, 0x86, 0, 4, 0x85, 1, 4, 0x85);
    body.push(0x00, ...u32(ts), ...u32(575_000_000), ...u32(170_000_000));
    body.push(0x41, 0, 0, 20, 0, 2, 0, 4, 0x85, 1, 4, 0x85);
    const offset = (ts + 3) & 0x1f;
    body.push(0x80 | (1 << 5) | offset, ...u32(575_000_100), ...u32(170_000_100));
    const header = [14, 0x20, 0x54, 0x08, ...u32(body.length), 0x2e, 0x46, 0x49, 0x54, 0, 0];
    const file = new Uint8Array([...header, ...body, 0, 0]);
    const crc = fitCrc(file, 0, file.length - 2);
    file[file.length - 2] = crc & 0xff;
    file[file.length - 1] = crc >> 8;

    const track = parseFit(file, 'compressed.fit');
    expect(track.points.map((p) => p.time - track.points[0].time)).toEqual([0, 3000]);
  });
});

describe('TCX', () => {
  const tcx = `<?xml version="1.0"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2" xmlns:ns3="http://www.garmin.com/xmlschemas/ActivityExtension/v2">
 <Activities><Activity Sport="Running"><Id>2026-11-14T16:30:00Z</Id>
  <Lap StartTime="2026-11-14T16:30:00Z"><Calories>300</Calories><Track>
   <Trackpoint><Time>2026-11-14T16:30:00Z</Time><Position><LatitudeDegrees>48.1</LatitudeDegrees><LongitudeDegrees>14.2</LongitudeDegrees></Position>
     <AltitudeMeters>281.4</AltitudeMeters><DistanceMeters>0</DistanceMeters><HeartRateBpm><Value>130</Value></HeartRateBpm><Cadence>85</Cadence>
     <Extensions><ns3:TPX><ns3:Speed>3.2</ns3:Speed></ns3:TPX></Extensions></Trackpoint>
   <Trackpoint><Time>2026-11-14T16:30:01Z</Time></Trackpoint>
   <Trackpoint><Time>2026-11-14T16:30:02Z</Time><Position><LatitudeDegrees>48.10003</LatitudeDegrees><LongitudeDegrees>14.2</LongitudeDegrees></Position>
     <DistanceMeters>3.3</DistanceMeters></Trackpoint>
  </Track></Lap>
  <Lap StartTime="2026-11-14T16:40:00Z"><Calories>45</Calories></Lap>
  <Creator><Name>Forerunner 265</Name></Creator></Activity></Activities>
</TrainingCenterDatabase>`;

  it('reads GPS, sensor values, sport, device and calories', () => {
    const t = parseTcx(tcx, 'run.tcx');
    expect(t.points).toHaveLength(2); // Punkt ohne Position wird ausgelassen
    expect(t.points[0]).toEqual({ time: Date.UTC(2026, 10, 14, 16, 30, 0), lat: 48.1, lon: 14.2, ele: 281.4, dist: 0, hr: 130, cad: 85, speed: 3.2 });
    expect(t.points[1].hr).toBeUndefined();
    expect(t.source).toMatchObject({ format: 'tcx', sport: 'running', device: 'Forerunner 265', calories: 345 });
  });

  it('round-trips through toTcx', () => {
    const track = sampleTrack();
    const back = parseTcx(toTcx(track), 'x.tcx');
    expect(back.points).toHaveLength(60);
    expect(back.points[40]).toMatchObject({ hr: 160, cad: track.points[40].cad, time: track.points[40].time });
    expect(back.points[40].speed).toBeCloseTo(track.points[40].speed!, 3);
    expect(back.points[59].dist).toBeCloseTo(cumulativeDistance(track.points)[59], 1);
  });
});

describe('GPX', () => {
  it('still reads the sample files', () => {
    const xml = readFileSync(new URL('../../public/samples/huber-10.gpx', import.meta.url), 'utf8');
    const t = parseGpx(xml, 'huber-10.gpx');
    expect(t.player.name).toBe('David Huber');
    expect(t.points.length).toBeGreaterThan(3000);
    expect(t.points[0].hr).toBe(118);
  });

  it('round-trips elevation, heart rate, cadence, temperature and speed', () => {
    const track = sampleTrack();
    const back = parseGpx(toGpx(track), 'x.gpx');
    expect(back.player.name).toBe('David Huber');
    expect(back.source?.sport).toBe('soccer');
    back.points.forEach((p, i) => {
      const o = track.points[i];
      expect(p.time).toBe(o.time);
      expect(p.hr).toBe(o.hr);
      expect(p.ele).toBeCloseTo(o.ele!, 1);
      expect(p.cad).toBe(o.cad);
      expect(p.temp).toBe(o.temp);
      expect(p.speed).toBeCloseTo(o.speed!, 3);
    });
  });

  it('escapes names in exports', () => {
    const t = { ...sampleTrack(), player: { name: 'A <&> B' } };
    expect(parseGpx(toGpx(t), 'x.gpx').player.name).toBe('A <&> B');
  });
});

describe('JSON', () => {
  it('round-trips the internal format without losing values', () => {
    const track = sampleTrack();
    const back = parseTrackJson(toJson(track), 'x.json');
    expect(back.points).toEqual(track.points);
    expect(back.player).toEqual(track.player);
    expect(back.source).toMatchObject({ format: 'json', sport: 'soccer', calories: 512 });
  });

  it('rejects foreign JSON', () => {
    expect(() => parseTrackJson('{"a":1}', 'x.json')).toThrow(/kein BackTrack-Track/);
    expect(() => parseTrackJson('nope', 'x.json')).toThrow(/keine gültige JSON/);
  });

  it('creates blobs for every export format', async () => {
    const track = sampleTrack();
    for (const f of ['gpx', 'tcx', 'fit', 'json'] as const) {
      expect((await exportTrack(track, f).arrayBuffer()).byteLength).toBeGreaterThan(1000);
    }
  });
});

describe('Apple Health', () => {
  it('parses Apple date format with timezone', () => {
    expect(parseAppleDate('2026-11-14 17:30:05 +0100')).toBe(START + 5000);
  });

  it('reads heart rate records and merges them into the route', () => {
    const xml = `<HealthData>
      <Record type="HKQuantityTypeIdentifierStepCount" startDate="2026-11-14 17:30:00 +0100" value="12"/>
      <Record type="HKQuantityTypeIdentifierHeartRate" sourceName="Apple Watch" unit="count/min" creationDate="x" startDate="2026-11-14 17:30:05 +0100" endDate="x" value="142"/>
      <Record type="HKQuantityTypeIdentifierHeartRate" sourceName="Apple Watch" unit="count/min" startDate="2026-11-14 17:30:00 +0100" value="138"/>
    </HealthData>`;
    const hr = parseAppleHeartRate(xml);
    expect(hr).toEqual([
      { time: START, bpm: 138 },
      { time: START + 5000, bpm: 142 },
    ]);
    const merged = mergeHeartRate(sampleTrack(false), hr);
    expect(merged.points.slice(0, 8).map((p) => p.hr)).toEqual([138, 138, 138, 142, 142, 142, 142, 142]);
    expect(merged.points[30].hr).toBeUndefined(); // > 10 s vom nächsten Wert entfernt
  });
});

describe('Import & Synchronisation', () => {
  it('removes duplicate activities and keeps the richest format', () => {
    const track = sampleTrack();
    const gpx = parseGpx(toGpx(track), 'huber.gpx');
    const fit = parseFit(encodeFit(track), 'huber.fit');
    const tcx = parseTcx(toTcx(track), 'huber.tcx');
    const json = parseTrackJson(toJson(track), 'huber.json');
    expect(sameActivity(fingerprintOf(gpx), fingerprintOf(fit))).toBe(true);
    expect(sameActivity(parseFingerprint(fingerprint(tcx))!, fingerprintOf(fit))).toBe(true);
    const { tracks, duplicates } = dedupe([gpx, tcx, fit, json]);
    expect(tracks).toHaveLength(1);
    expect(duplicates).toHaveLength(3);
    expect(tracks[0].source?.format).toBe('fit');
    expect(duplicates[0]).toMatch(/huber\.gpx/);
  });

  it('keeps players that start at the same time on different spots apart', () => {
    const a = sampleTrack();
    const b = { ...a, points: a.points.map((p) => ({ ...p, lat: p.lat + 0.0002 })) }; // ~22 m daneben
    expect(dedupe([a, b]).tracks).toHaveLength(2);
  });

  it('matches positions across a rounding boundary', () => {
    const probe = (lat: number): [number, number] => [lat, 14.25];
    const f = { start: START, end: START + 60_000, probes: [0, 1, 2, 3, 4].map((i) => probe(48.2682349999 + i * 1e-4)) };
    const g = { start: START + 400, end: START + 60_300, probes: [0, 1, 2, 3, 4].map((i) => probe(48.2682350001 + i * 1e-4)) };
    expect(sameActivity(f, g)).toBe(true);
  });

  it('keeps two players apart that start at the same spot at kick-off', () => {
    const a = sampleTrack();
    const b = { ...a, points: a.points.map((p, i) => ({ ...p, lon: p.lon + (i < 3 ? 0 : 0.0003) })) }; // ab Sekunde 3 ~22 m daneben
    expect(dedupe([a, b]).tracks).toHaveLength(2);
  });

  it('serializes fingerprints for the database', () => {
    const t = sampleTrack();
    expect(sameActivity(parseFingerprint(fingerprint(t))!, fingerprintOf(t))).toBe(true);
    expect(parseFingerprint('123:1:2')).toBeUndefined();
  });

  it('imports mixed files, keeps the original file and reports unsupported ones', async () => {
    const a = sampleTrack();
    const b = { ...sampleTrack(), points: sampleTrack().points.map((p) => ({ ...p, time: p.time + 3_600_000 })) };
    const files = [
      new File([toTcx(a)], 'a.tcx'),
      new File([encodeFit(b)], 'b.fit'),
      new File(['hello'], 'notes.txt'),
    ];
    const result = await importFiles(files);
    expect(result.tracks.map((t) => t.source?.format).sort()).toEqual(['fit', 'tcx']);
    expect(result.tracks.every((t) => t.source?.file instanceof Blob)).toBe(true);
    expect(result.errors).toEqual(['notes.txt: nur .gpx, .tcx, .fit, .json und .zip werden unterstützt.']);
  });

  it('packs points compactly and stays compatible with old rows', () => {
    const track = sampleTrack();
    expect(unpack(pack(track.points))).toEqual(track.points);
    expect(pack(sampleTrack(false).points)[0]).toHaveLength(3);
    expect(unpack([[1, 2, 3, 140]])).toEqual([{ time: 1, lat: 2, lon: 3, hr: 140 }]);
    expect(unpack([[1, 2, 3, null]])).toEqual([{ time: 1, lat: 2, lon: 3 }]);
  });
});

describe('Sprints & Höhe', () => {
  it('detects sprint events with duration, distance, top speed and acceleration', () => {
    const m = computeMetrics(sampleTrack());
    expect(m.sprints).toBe(1);
    expect(m.sprintEvents).toHaveLength(1);
    const s = m.sprintEvents[0];
    expect(s.maxKmh).toBeGreaterThan(25);
    expect(s.durationS).toBeGreaterThanOrEqual(4);
    expect(s.durationS).toBeLessThanOrEqual(8);
    expect(s.distanceM).toBeGreaterThan(25);
    expect(s.peakAccel).toBeGreaterThan(1);
    expect(s.offsetMin).toBeCloseTo(0.5, 1);
    expect(s.avgHr).toBeGreaterThan(145);
  });

  it('sums elevation gain and ignores noise', () => {
    expect(elevationGain([{ ele: 100 }, { ele: 101 }, { ele: 100.5 }, { ele: 105 }, { ele: 103 }, { ele: 106 }].map((p, i) => ({ ...p, time: i, lat: 0, lon: 0 })))).toBe(8);
    expect(elevationGain(sampleTrack(false).points)).toBeUndefined();
  });
});
