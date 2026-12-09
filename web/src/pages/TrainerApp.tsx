import { useEffect, useMemo, useState } from 'react';
import type { Track } from '../types';
import { computeMetrics } from '../lib/metrics';
import { fmt } from '../lib/format';
import { hasRole, type User } from '../lib/auth';
import { ACCEPTED_FILES, importFiles } from '../lib/import';
import { useClub, withMember } from '../lib/club';
import { db } from '../lib/db';
import { go, useRoute } from '../lib/route';
import { CompareIcon, PitchIcon, PlayerIcon, TeamIcon, TrackingIcon, UploadIcon } from '../components/Icons';
import Shell from '../components/Shell';
import UploadZone from '../components/UploadZone';
import { PitchContext } from '../components/PitchHeatmap';
import { useEinheitPitch } from '../lib/pitchFit';
import Overview from './Overview';
import PlayerPage from './PlayerPage';
import TrainerCompare from './TrainerCompare';
import KaderPage from './KaderPage';
import NotesPanel from '../components/NotesPanel';
import { useNotes, type Note } from '../lib/notes';
import SpielePage from './SpielePage';

// Beispiel-ZIP in public/samples: die GPX-Dateien plus index.json mit Spielernamen und Rückennummern.
const SAMPLE_ZIP = `${import.meta.env.BASE_URL}samples/beispiel-training.zip`;
const TEAM_KEY = 'backtrack.team';

interface Props {
  user: User;
  onLogout: () => void;
  onSwitchRole: () => void;
  onCreatePlayerAccount: () => Promise<void>;
}

export default function TrainerApp({ user, onLogout, onSwitchRole, onCreatePlayerAccount }: Props) {
  const actions = useClub();
  const { club } = actions;
  const route = useRoute();
  const [teamId, setTeamId] = useState<string | undefined>(() => {
    try {
      return localStorage.getItem(TEAM_KEY) ?? undefined;
    } catch {
      return undefined;
    }
  });
  const [einheitId, setEinheitId] = useState<string>();
  const [tracks, setTracks] = useState<Track[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const playerAccount = hasRole(user, 'spieler');

  // Jeder Trainer sieht nur seine eigenen Teams.
  const teams = club?.teams.filter((t) => t.trainer === user.id) ?? [];
  const team = teams.find((t) => t.id === teamId) ?? teams[0];
  const einheiten = (club?.einheiten.filter((e) => e.teamId === team?.id) ?? []).sort((a, b) => b.start - a.start);
  // Filter nach Art (Training, Spiel, Sportart der Uhr) und Zeitraum.
  const [kindFilter, setKindFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const kinds = [...new Set(einheiten.map((e) => e.kind).filter(Boolean))].sort();
  const visible = einheiten.filter(
    (e) =>
      (!kindFilter || e.kind === kindFilter) &&
      (!fromDate || e.start >= Date.parse(`${fromDate}T00:00:00`)) &&
      (!toDate || e.start <= Date.parse(`${toDate}T23:59:59`)),
  );
  const einheit = visible.find((e) => e.id === einheitId) ?? visible[0] ?? einheiten.find((e) => e.id === einheitId) ?? einheiten[0];

  useEffect(() => {
    try {
      if (team) localStorage.setItem(TEAM_KEY, team.id);
    } catch {
      // nur Komfort
    }
  }, [team]);

  // Tracks der gewählten Einheit laden, mit aktuellen Kaderdaten.
  useEffect(() => {
    if (!einheit || !team) {
      setTracks([]);
      return;
    }
    let live = true;
    db.getTracks(einheit.entries.map((x) => x.trackId)).then((loaded) => {
      if (!live) return;
      const member = (trackId: string) => team.members.find((m) => m.id === einheit.entries.find((x) => x.trackId === trackId)?.memberId);
      setTracks(loaded.map((t) => withMember(t, member(t.id))));
    });
    return () => {
      live = false;
    };
  }, [einheit, team]);

  const metrics = useMemo(() => new Map(tracks.map((t) => [t.id, computeMetrics(t)])), [tracks]);
  const pitch = useEinheitPitch(einheit?.id, tracks);
  const notes = useNotes(team?.id);

  async function addFiles(files: File[]) {
    if (!files.length || !team) return;
    setBusy(true);
    const result = await importFiles(files);
    const created = await actions.importInto(team.id, result);
    setBusy(false);
    setErrors(created || result.errors.length ? result.errors : ['Diese Dateien sind in diesem Team schon vorhanden.']);
    if (created) {
      setEinheitId(created.id);
      go('uebersicht');
    }
  }

  async function loadSample() {
    const blob = await (await fetch(SAMPLE_ZIP)).blob();
    addFiles([new File([blob], 'beispiel-training.zip')]);
  }

  function newTeam() {
    const name = prompt('Name des neuen Teams', 'U18');
    if (name?.trim()) {
      const t = actions.addTeam(user.id, name);
      setTeamId(t.id);
      setEinheitId(undefined);
      go('uebersicht');
    }
  }

  const roleSwitch = playerAccount ? { label: 'Zur Spieleransicht', onClick: onSwitchRole } : undefined;

  if (!club) return null;

  // Noch kein Team: zuerst eines anlegen.
  if (!team) {
    return (
      <Shell user={user} nav={[]} active="" onLogout={onLogout} roleSwitch={roleSwitch} eyebrow={`Hallo ${user.name.split(' ')[0]}`} title="Erstes Team anlegen">
        <form
          className="panel create-team"
          onSubmit={(e) => {
            e.preventDefault();
            const name = String(new FormData(e.currentTarget).get('name'));
            setTeamId(actions.addTeam(user.id, name).id);
          }}
        >
          <p className="muted">Lege für jede Mannschaft, die du trainierst, ein eigenes Team an. Weitere Teams kannst du jederzeit hinzufügen.</p>
          <div className="team-row">
            <label className="field grow">
              <span>Teamname</span>
              <input name="name" required placeholder="z. B. U18 oder Kampfmannschaft" />
            </label>
            <button className="btn-primary">Team anlegen</button>
          </div>
        </form>
      </Shell>
    );
  }

  const player = route.page === 'player' ? (tracks.find((t) => t.id === route.id) ?? tracks[0]) : undefined;
  const einheitLabel = (id?: string) => {
    const e = einheiten.find((x) => x.id === id);
    return e ? `${fmt.short(e.start)} · ${e.title}` : undefined;
  };
  const memberName = (id?: string) => team.members.find((m) => m.id === id)?.name;
  const playerMember = player && einheit?.entries.find((x) => x.trackId === player.id)?.memberId;
  const allEinheiten = club.einheiten.filter((e) => teams.some((t) => t.id === e.teamId)).sort((a, b) => b.start - a.start);
  const empty = !einheit;
  const page = route.page === 'kader' || route.page === 'spiele' || !empty ? route.page : 'upload';

  const nav = [
    ...(empty
      ? []
      : [
          { key: 'overview', hash: 'uebersicht', label: 'Übersicht', icon: <PitchIcon /> },
          { key: 'player', hash: `spieler-${player?.id ?? tracks[0]?.id ?? ''}`, label: 'Spieler', icon: <PlayerIcon /> },
          { key: 'compare', hash: 'vergleich', label: 'Vergleich', icon: <CompareIcon /> },
        ]),
    { key: 'spiele', hash: 'spiele', label: 'Spiele', icon: <TrackingIcon /> },
    { key: 'kader', hash: 'kader', label: 'Kader', icon: <TeamIcon /> },
  ];

  const titles = {
    overview: 'Übersicht',
    player: 'Spieleranalyse',
    compare: 'Spielervergleich',
    kader: 'Kader',
    upload: 'Daten hochladen',
    spiele: 'Spiele',
  };
  const eyebrow =
    page === 'spiele'
      ? 'Vorbereiten, anlegen, Daten hochladen'
      : page === 'kader' || page === 'upload' || !einheit
      ? team.name
      : [team.name, einheit.title, einheit.kind, `${fmt.date(einheit.start)}, ${fmt.time(einheit.start)} Uhr`].filter(Boolean).join(' · ');

  const sidebar = (
    <div className="team-pick">
        <select
          value={team.id}
          aria-label="Team wählen"
          onChange={(e) => {
            if (e.target.value === '+') return newTeam();
            setTeamId(e.target.value);
            setEinheitId(undefined);
          }}
        >
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
          <option value="+">+ Neues Team …</option>
        </select>
    </div>
  );

  return (
    <Shell
      user={user}
      nav={nav}
      active={page}
      sidebar={sidebar}
      roleSwitch={roleSwitch}
      onLogout={onLogout}
      eyebrow={eyebrow}
      title={titles[page]}
      aside={
        page !== 'kader' &&
        page !== 'spiele' &&
        !empty && (
          <div className="top-actions">
            {kinds.length > 1 && (
              <select value={kindFilter} onChange={(e) => setKindFilter(e.target.value)} aria-label="Nach Art filtern">
                <option value="">Alle Arten</option>
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            )}
            {einheiten.length > 1 && (
              <>
                <input type="date" className="filter-date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} aria-label="Von Datum" title="Von" />
                <input type="date" className="filter-date" value={toDate} onChange={(e) => setToDate(e.target.value)} aria-label="Bis Datum" title="Bis" />
              </>
            )}
            {visible.length > 1 && (
              <select value={einheit.id} onChange={(e) => setEinheitId(e.target.value)} aria-label="Einheit wählen">
                {visible.map((e) => (
                  <option key={e.id} value={e.id}>
                    {fmt.short(e.start)} · {e.title}
                  </option>
                ))}
              </select>
            )}
            <label className="btn">
              <UploadIcon />
              Daten hinzufügen
              <input
                type="file"
                accept={ACCEPTED_FILES}
                multiple
                hidden
                onChange={(e) => {
                  addFiles(Array.from(e.target.files ?? []));
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        )
      }
    >
      {notes.error && (
        <div className="error" role="alert">
          <p>Notizen: {notes.error}</p>
        </div>
      )}

      {actions.error && (
        <div className="error" role="alert">
          <p>{actions.error}</p>
        </div>
      )}

      {errors.length > 0 && (
        <div className="error" role="alert">
          {errors.map((e) => (
            <p key={e}>{e}</p>
          ))}
        </div>
      )}

      {page === 'upload' && (
        <div className="page">
          <UploadZone onFiles={addFiles} busy={busy} />
          <p className="muted center">
            Noch keine Datei zur Hand?{' '}
            <button className="link" onClick={loadSample}>
              Beispiel-Training laden
            </button>{' '}
            oder{' '}
            <a className="link" href={SAMPLE_ZIP} download>
              Beispiel-ZIP herunterladen
            </a>
          </p>
        </div>
      )}

      {page === 'spiele' && (
        <SpielePage
          user={user}
          club={club}
          teams={teams}
          importInto={actions.importInto}
          onOpen={(_game, e) => {
            setTeamId(e.teamId);
            setEinheitId(e.id);
            go('uebersicht');
          }}
        />
      )}

      {page === 'kader' && (
        <KaderPage
          team={team}
          einheiten={einheiten}
          trainerEmail={user.email}
          actions={actions}
          hasPlayerAccount={playerAccount}
          onCreatePlayerAccount={onCreatePlayerAccount}
          onTeamDeleted={() => {
            setTeamId(undefined);
            setEinheitId(undefined);
          }}
        />
      )}

      <PitchContext.Provider value={pitch}>
        {tracks.length > 0 && page === 'overview' && einheit && (
          <>
            <Overview tracks={tracks} metrics={metrics} onOpen={(id) => go(`spieler-${id}`)} />
            <div className="page">
              <NotesPanel
                title={`Notizen zu „${einheit.title}“`}
                hint="Nur für dich sichtbar · Spieler-Notizen dieser Einheit stehen mit Namen dabei"
                notes={notes.notes.filter((n) => n.einheitId === einheit.id)}
                context={(n: Note) => memberName(n.memberId)}
                onAdd={(text) => notes.add({ einheitId: einheit.id, text })}
                onUpdate={notes.update}
                onDelete={notes.remove}
              />
            </div>
          </>
        )}
        {tracks.length > 0 && page === 'player' && player && (
          <PlayerPage
            track={player}
            metrics={metrics.get(player.id)!}
            all={[...metrics.values()]}
            choices={tracks.map((t) => ({ id: t.id, label: `${t.player.number ? `${t.player.number} · ` : ''}${t.player.name}` }))}
            value={player.id}
            onSelect={(id) => go(`spieler-${id}`)}
            notes={
              playerMember && (
                <NotesPanel
                  key={playerMember}
                  title={`Notizen zu ${player.player.name}`}
                  hint="Nur für dich sichtbar · alle Einheiten"
                  notes={notes.notes.filter((n) => n.memberId === playerMember)}
                  context={(n: Note) => einheitLabel(n.einheitId) ?? 'Allgemein'}
                  scopes={[
                    { id: 'einheit', label: `Zu dieser Einheit (${einheitLabel(einheit?.id)})` },
                    { id: 'allgemein', label: 'Allgemein zum Spieler' },
                  ]}
                  onAdd={(text, scope) =>
                    notes.add({ memberId: playerMember, einheitId: scope === 'einheit' ? einheit?.id : undefined, text })
                  }
                  onUpdate={notes.update}
                  onDelete={notes.remove}
                />
              )
            }
            onOriginal={() =>
              db
                .getOriginal(team.id, player)
                .then((blob) => {
                  const a = document.createElement('a');
                  a.href = URL.createObjectURL(blob);
                  a.download = player.source?.fileName || `${player.player.name}.${player.source?.format ?? 'gpx'}`;
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
                })
                .catch((err) => setErrors([`Originaldatei nicht verfügbar: ${(err as Error).message}`]))
            }
          />
        )}
        {tracks.length > 0 && page === 'compare' && einheit && (
          <TrainerCompare key={einheit.id} teams={teams} einheiten={allEinheiten} current={einheit} tracks={tracks} />
        )}
      </PitchContext.Provider>
    </Shell>
  );
}
