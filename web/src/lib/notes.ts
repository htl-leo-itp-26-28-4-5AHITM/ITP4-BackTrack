import { useCallback, useEffect, useState } from 'react';
import { check, supabase } from './supabase';

// Notizen des Trainers zu Einheiten (Spiele, Trainings) und Spielern.
// Nur der Trainer des Teams kann sie lesen und schreiben (Regel in der Datenbank).

export interface Note {
  id: string;
  teamId: string;
  einheitId?: string; // gesetzt: gehört zu dieser Einheit
  memberId?: string; // gesetzt: gehört zu diesem Spieler
  text: string;
  createdAt: number;
}

interface Row {
  id: string;
  team_id: string;
  einheit_id: string | null;
  member_id: string | null;
  text: string;
  created_at: string;
}

const fromRow = (r: Row): Note => ({
  id: r.id,
  teamId: r.team_id,
  einheitId: r.einheit_id ?? undefined,
  memberId: r.member_id ?? undefined,
  text: r.text,
  createdAt: Date.parse(r.created_at),
});

export function useNotes(teamId: string | undefined) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [error, setError] = useState<string>();

  const reload = useCallback(async () => {
    if (!teamId) return setNotes([]);
    try {
      const rows = check(
        await supabase.from('notes').select('*').eq('team_id', teamId).order('created_at', { ascending: false }),
      ) as Row[];
      setNotes(rows.map(fromRow));
      setError(undefined);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [teamId]);

  useEffect(() => {
    reload();
  }, [reload]);

  async function run(job: () => Promise<unknown>) {
    try {
      await job();
    } catch (err) {
      setError((err as Error).message);
    }
    await reload();
  }

  return {
    notes,
    error,
    add: (n: { einheitId?: string; memberId?: string; text: string }) =>
      run(async () =>
        check(
          await supabase
            .from('notes')
            .insert({ team_id: teamId, einheit_id: n.einheitId ?? null, member_id: n.memberId ?? null, text: n.text.trim() }),
        ),
      ),
    update: (id: string, text: string) => run(async () => check(await supabase.from('notes').update({ text: text.trim() }).eq('id', id))),
    remove: (id: string) => run(async () => check(await supabase.from('notes').delete().eq('id', id))),
  };
}

export type NotesApi = ReturnType<typeof useNotes>;
