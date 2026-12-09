import { useEffect, useMemo, useState } from 'react';
import type { Track } from '../types';
import { computeMetrics } from '../lib/metrics';
import { fmt } from '../lib/format';
import { withMember, type Einheit, type Team } from '../lib/club';
import { db } from '../lib/db';
import { useEinheitPitch } from '../lib/pitchFit';
import ComparePage from './ComparePage';

interface Props {
  teams: Team[]; // Teams des Trainers
  einheiten: Einheit[]; // alle Einheiten dieser Teams, neueste zuerst
  current: Einheit; // oben gewählte Einheit, Standard für beide Seiten
  tracks: Track[]; // schon geladene Tracks der aktuellen Einheit
}

interface Side {
  einheitId: string;
  trackId?: string;
}

// Spielervergleich für Trainer: jede Seite kann aus einer anderen Einheit (Spiel, Training) kommen.
export default function TrainerCompare({ teams, einheiten, current, tracks }: Props) {
  const [a, setA] = useState<Side>({ einheitId: current.id, trackId: tracks[0]?.id });
  const [b, setB] = useState<Side>({ einheitId: current.id, trackId: tracks[1]?.id ?? tracks[0]?.id });

  const ea = einheiten.find((e) => e.id === a.einheitId) ?? current;
  const eb = einheiten.find((e) => e.id === b.einheitId) ?? current;
  const tracksA = useEinheitTracks(ea, teams, current, tracks);
  const tracksB = useEinheitTracks(eb, teams, current, tracks);
  const pitchA = useEinheitPitch(ea.id, tracksA ?? []);
  const pitchB = useEinheitPitch(eb.id, tracksB ?? []);

  const ta = tracksA?.find((t) => t.id === a.trackId) ?? tracksA?.[0];
  const tb = tracksB?.find((t) => t.id === b.trackId) ?? tracksB?.find((t) => t.id !== ta?.id) ?? tracksB?.[0];
  const metrics = useMemo(() => new Map([ta, tb].filter((t): t is Track => !!t).map((t) => [t.id, computeMetrics(t)])), [ta, tb]);

  const multiTeam = teams.length > 1;
  const label = (e: Einheit) =>
    [multiTeam && teams.find((t) => t.id === e.teamId)?.name, fmt.short(e.start), e.title].filter(Boolean).join(' · ');
  const einheitOptions = einheiten.map((e) => ({ id: e.id, label: label(e) }));
  const playerOptions = (ts?: Track[]) =>
    (ts ?? []).map((t) => ({ id: t.id, label: `${t.player.number ? `${t.player.number} · ` : ''}${t.player.name}` }));

  // Beim Wechsel der Einheit möglichst denselben Spieler behalten.
  const switchEinheit = (side: Side, set: (s: Side) => void) => (einheitId: string) => {
    const from = einheiten.find((e) => e.id === side.einheitId);
    const to = einheiten.find((e) => e.id === einheitId);
    const member = from?.entries.find((x) => x.trackId === side.trackId)?.memberId;
    set({ einheitId, trackId: to?.entries.find((x) => x.memberId === member)?.trackId });
  };

  if (!ta || !tb) return <p className="muted center">Lade Daten …</p>;

  return (
    <ComparePage
      a={ta}
      b={tb}
      metrics={metrics}
      optionsA={playerOptions(tracksA)}
      optionsB={playerOptions(tracksB)}
      onChange={(idA, idB) => {
        setA({ ...a, trackId: idA });
        setB({ ...b, trackId: idB });
      }}
      einheitA={{ value: ea.id, options: einheitOptions, onChange: switchEinheit(a, setA) }}
      einheitB={{ value: eb.id, options: einheitOptions, onChange: switchEinheit(b, setB) }}
      pitchA={pitchA}
      pitchB={pitchB}
      labelA={label(ea)}
      labelB={label(eb)}
    />
  );
}

// Tracks einer Einheit mit aktuellen Kaderdaten; die aktuelle Einheit ist schon geladen.
function useEinheitTracks(einheit: Einheit, teams: Team[], current: Einheit, currentTracks: Track[]) {
  const [loaded, setLoaded] = useState<{ id: string; tracks: Track[] }>();
  const isCurrent = einheit.id === current.id;

  useEffect(() => {
    if (isCurrent) return;
    let live = true;
    const team = teams.find((t) => t.id === einheit.teamId);
    db.getTracks(einheit.entries.map((x) => x.trackId)).then((ts) => {
      if (!live) return;
      const member = (trackId: string) => team?.members.find((m) => m.id === einheit.entries.find((x) => x.trackId === trackId)?.memberId);
      setLoaded({ id: einheit.id, tracks: ts.map((t) => withMember(t, member(t.id))) });
    });
    return () => {
      live = false;
    };
  }, [einheit, teams, isCurrent]);

  if (isCurrent) return currentTracks;
  return loaded?.id === einheit.id ? loaded.tracks : undefined;
}
