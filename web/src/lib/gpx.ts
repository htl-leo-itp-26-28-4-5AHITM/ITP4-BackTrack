import type { Player, Track, TrackPoint } from '../types';
import { trackId } from './slug';

// Liest eine GPX-Datei (z. B. von einer Garmin- oder Polar-Uhr oder aus dem Apple-Health-Export).
// Puls, Kadenz, Temperatur und Tempo stehen in <extensions>, je nach Hersteller als
// <gpxtpx:hr>, <ns3:hr>, <gpxtpx:cad>, <gpxtpx:atemp>, <gpxtpx:speed> oder <speed>.
export function parseGpx(xml: string, fileName: string, player?: Player): Track {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) {
    throw new Error(`${fileName} ist keine gültige GPX-Datei.`);
  }

  const points: TrackPoint[] = [];
  for (const trkpt of Array.from(doc.getElementsByTagNameNS('*', 'trkpt'))) {
    const time = text(trkpt, 'time');
    if (!time) continue;
    const p: TrackPoint = {
      time: Date.parse(time),
      lat: Number(trkpt.getAttribute('lat')),
      lon: Number(trkpt.getAttribute('lon')),
    };
    if (!Number.isFinite(p.time) || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;
    setNum(p, 'hr', text(trkpt, 'hr'));
    setNum(p, 'ele', text(trkpt, 'ele'));
    setNum(p, 'cad', text(trkpt, 'cad'));
    setNum(p, 'temp', text(trkpt, 'atemp') ?? text(trkpt, 'wtemp'));
    setNum(p, 'speed', text(trkpt, 'speed'));
    setNum(p, 'power', text(trkpt, 'power'));
    points.push(p);
  }
  if (points.length < 2) {
    throw new Error(`${fileName} enthält zu wenige Trackpunkte.`);
  }

  const name = doc.querySelector('trk > name')?.textContent?.trim() || fileName.replace(/\.gpx$/i, '');
  const creator = doc.documentElement.getAttribute('creator') ?? undefined;
  const type = doc.querySelector('trk > type')?.textContent?.trim() || undefined;
  return {
    id: trackId(name, points[0].time),
    player: player ?? { name },
    points,
    source: { format: 'gpx', fileName, device: creator, sport: type },
  };
}

function text(el: Element, tag: string) {
  return el.getElementsByTagNameNS('*', tag)[0]?.textContent?.trim() || undefined;
}

// Nur gültige Zahlen übernehmen, fehlende Sensorwerte bleiben undefined.
export function setNum<K extends keyof TrackPoint>(p: TrackPoint, key: K, value: string | undefined) {
  if (value === undefined) return;
  const n = Number(value);
  if (Number.isFinite(n)) (p[key] as number) = n;
}
