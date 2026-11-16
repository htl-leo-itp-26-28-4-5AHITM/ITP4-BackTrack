import type { Player, Track, TrackPoint } from '../types';
import { setNum } from './gpx';
import { trackId } from './slug';

// Liest eine TCX-Datei (Garmin Training Center): GPS, Höhe, Strecke, Puls, Kadenz und Tempo pro Punkt,
// Sportart und Kalorien pro Aktivität bzw. Runde.
export function parseTcx(xml: string, fileName: string, player?: Player): Track {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error(`${fileName} ist keine gültige TCX-Datei.`);

  const points: TrackPoint[] = [];
  for (const tp of Array.from(doc.getElementsByTagNameNS('*', 'Trackpoint'))) {
    const time = child(tp, 'Time');
    const lat = child(tp, 'LatitudeDegrees');
    const lon = child(tp, 'LongitudeDegrees');
    if (!time || lat === undefined || lon === undefined) continue; // Punkte ohne GPS (z. B. Pause) auslassen
    const p: TrackPoint = { time: Date.parse(time), lat: Number(lat), lon: Number(lon) };
    if (!Number.isFinite(p.time) || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;
    setNum(p, 'ele', child(tp, 'AltitudeMeters'));
    setNum(p, 'dist', child(tp, 'DistanceMeters'));
    const hr = tp.getElementsByTagNameNS('*', 'HeartRateBpm')[0];
    setNum(p, 'hr', hr ? child(hr, 'Value') : undefined);
    setNum(p, 'cad', child(tp, 'Cadence') ?? child(tp, 'RunCadence'));
    setNum(p, 'speed', child(tp, 'Speed'));
    setNum(p, 'power', child(tp, 'Watts'));
    points.push(p);
  }
  if (points.length < 2) throw new Error(`${fileName} enthält zu wenige Trackpunkte mit GPS.`);
  points.sort((a, b) => a.time - b.time);

  const activity = doc.getElementsByTagNameNS('*', 'Activity')[0];
  const calories = Array.from(doc.getElementsByTagNameNS('*', 'Calories'))
    .map((c) => Number(c.textContent))
    .filter(Number.isFinite);
  const creator = activity?.getElementsByTagNameNS('*', 'Creator')[0];
  const name = fileName.replace(/\.tcx$/i, '');

  return {
    id: trackId(name, points[0].time),
    player: player ?? { name },
    points,
    source: {
      format: 'tcx',
      fileName,
      sport: activity?.getAttribute('Sport')?.toLowerCase() || undefined,
      device: creator ? child(creator, 'Name') : undefined,
      calories: calories.length ? calories.reduce((a, b) => a + b, 0) : undefined,
    },
  };
}

function child(el: Element, tag: string) {
  return el.getElementsByTagNameNS('*', tag)[0]?.textContent?.trim() || undefined;
}
