import type { Player, Track, TrackPoint } from '../types';
import { encodeFit } from './fit';
import { haversine } from './geo';
import { trackId } from './slug';

// Export eines Tracks als GPX (einfach), TCX und FIT (mit allen Sensorwerten) oder JSON (internes Format).
// Alle Formate behalten die Original-Zeitstempel und -Abtastintervalle.

export type ExportFormat = 'gpx' | 'tcx' | 'fit' | 'json';

const iso = (ms: number) => new Date(ms).toISOString();
const esc = (s: string) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);
const tag = (name: string, value: number | undefined, digits?: number) =>
  value === undefined || !Number.isFinite(value) ? '' : `<${name}>${digits === undefined ? value : value.toFixed(digits)}</${name}>`;

/** Kumulierte Strecke in m: Wert der Uhr, falls vorhanden, sonst aus den GPS-Punkten berechnet. */
export function cumulativeDistance(points: TrackPoint[]): number[] {
  if (points.every((p) => p.dist !== undefined)) return points.map((p) => p.dist!);
  let total = 0;
  return points.map((p, i) => {
    if (i > 0) total += haversine(points[i - 1].lat, points[i - 1].lon, p.lat, p.lon);
    return total;
  });
}

export function toGpx(track: Track): string {
  const pts = track.points
    .map((p) => {
      const ext = [tag('gpxtpx:hr', p.hr), tag('gpxtpx:cad', p.cad), tag('gpxtpx:atemp', p.temp), tag('gpxtpx:speed', p.speed, 3)].join('');
      return (
        `<trkpt lat="${p.lat.toFixed(7)}" lon="${p.lon.toFixed(7)}">${tag('ele', p.ele, 1)}<time>${iso(p.time)}</time>` +
        (ext ? `<extensions><gpxtpx:TrackPointExtension>${ext}</gpxtpx:TrackPointExtension></extensions>` : '') +
        `</trkpt>`
      );
    })
    .join('\n      ');
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="BackTrack" xmlns="http://www.topografix.com/GPX/1/1"
  xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v2">
  <metadata><time>${iso(track.points[0].time)}</time></metadata>
  <trk>
    <name>${esc(track.player.name)}</name>${track.source?.sport ? `\n    <type>${esc(track.source.sport)}</type>` : ''}
    <trkseg>
      ${pts}
    </trkseg>
  </trk>
</gpx>
`;
}

// TCX kennt nur Running, Biking und Other.
const tcxSport = (sport?: string) => (sport === 'running' ? 'Running' : sport === 'cycling' ? 'Biking' : 'Other');

export function toTcx(track: Track): string {
  const pts = track.points;
  const dist = cumulativeDistance(pts);
  const hrs = pts.map((p) => p.hr).filter((h): h is number => h !== undefined);
  const start = iso(pts[0].time);
  const seconds = (pts[pts.length - 1].time - pts[0].time) / 1000;
  const body = pts
    .map(
      (p, i) =>
        `<Trackpoint><Time>${iso(p.time)}</Time><Position><LatitudeDegrees>${p.lat.toFixed(7)}</LatitudeDegrees>` +
        `<LongitudeDegrees>${p.lon.toFixed(7)}</LongitudeDegrees></Position>${tag('AltitudeMeters', p.ele, 1)}` +
        `<DistanceMeters>${dist[i].toFixed(2)}</DistanceMeters>` +
        (p.hr !== undefined ? `<HeartRateBpm><Value>${Math.round(p.hr)}</Value></HeartRateBpm>` : '') +
        tag('Cadence', p.cad !== undefined ? Math.round(p.cad) : undefined) +
        (p.speed !== undefined || p.power !== undefined
          ? `<Extensions><ns3:TPX>${tag('ns3:Speed', p.speed, 3)}${tag('ns3:Watts', p.power)}</ns3:TPX></Extensions>`
          : '') +
        `</Trackpoint>`,
    )
    .join('\n          ');
  return `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"
  xmlns:ns3="http://www.garmin.com/xmlschemas/ActivityExtension/v2">
  <Activities>
    <Activity Sport="${tcxSport(track.source?.sport)}">
      <Id>${start}</Id>
      <Lap StartTime="${start}">
        <TotalTimeSeconds>${seconds.toFixed(1)}</TotalTimeSeconds>
        <DistanceMeters>${dist[dist.length - 1].toFixed(2)}</DistanceMeters>
        <Calories>${Math.round(track.source?.calories ?? 0)}</Calories>${
          hrs.length
            ? `\n        <AverageHeartRateBpm><Value>${Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length)}</Value></AverageHeartRateBpm>` +
              `\n        <MaximumHeartRateBpm><Value>${Math.max(...hrs)}</Value></MaximumHeartRateBpm>`
            : ''
        }
        <Intensity>Active</Intensity>
        <TriggerMethod>Manual</TriggerMethod>
        <Track>
          ${body}
        </Track>
      </Lap>
      <Notes>${esc(track.player.name)}</Notes>
    </Activity>
  </Activities>
</TrainingCenterDatabase>
`;
}

// ---------- JSON (internes Format) ----------

export const JSON_FORMAT = 'backtrack-track';

interface TrackJson {
  format: typeof JSON_FORMAT;
  version: 1;
  player: Player;
  source?: Omit<NonNullable<Track['source']>, 'file'>;
  points: TrackPoint[];
}

export function toJson(track: Track): string {
  const { file: _file, ...source } = track.source ?? ({} as NonNullable<Track['source']>);
  const data: TrackJson = {
    format: JSON_FORMAT,
    version: 1,
    player: track.player,
    source: track.source ? source : undefined,
    points: track.points,
  };
  return JSON.stringify(data);
}

export function parseTrackJson(text: string, fileName: string, player?: Player): Track {
  let data: TrackJson;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`${fileName} ist keine gültige JSON-Datei.`);
  }
  if (data?.format !== JSON_FORMAT || !Array.isArray(data.points)) throw new Error(`${fileName} ist kein BackTrack-Track.`);
  const points = data.points.filter(
    (p) => Number.isFinite(p?.time) && Number.isFinite(p?.lat) && Number.isFinite(p?.lon),
  );
  if (points.length < 2) throw new Error(`${fileName} enthält zu wenige Trackpunkte.`);
  const who = player ?? data.player ?? { name: fileName.replace(/\.json$/i, '') };
  return {
    id: trackId(who.name, points[0].time),
    player: who,
    points,
    source: { ...data.source, format: 'json', fileName },
  };
}

// ---------- Download ----------

export function exportTrack(track: Track, format: ExportFormat): Blob {
  switch (format) {
    case 'gpx':
      return new Blob([toGpx(track)], { type: 'application/gpx+xml' });
    case 'tcx':
      return new Blob([toTcx(track)], { type: 'application/vnd.garmin.tcx+xml' });
    case 'fit':
      return new Blob([encodeFit(track, cumulativeDistance(track.points))], { type: 'application/vnd.ant.fit' });
    case 'json':
      return new Blob([toJson(track)], { type: 'application/json' });
  }
}

export function downloadTrack(track: Track, format: ExportFormat) {
  const url = URL.createObjectURL(exportTrack(track, format));
  const a = document.createElement('a');
  const day = new Date(track.points[0].time).toISOString().slice(0, 10);
  a.href = url;
  a.download = `${track.player.name || 'track'}-${day}.${format}`.replace(/[\\/:*?"<>|]+/g, '_');
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
