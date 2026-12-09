import { useState } from 'react';
import type { Note } from '../lib/notes';
import { fmt } from '../lib/format';

interface Scope {
  id: string;
  label: string;
}

interface Props {
  title: string;
  hint?: string;
  notes: Note[];
  context?: (n: Note) => string | undefined; // z. B. zu welcher Einheit eine Spieler-Notiz gehört
  scopes?: Scope[]; // Auswahl, wozu eine neue Notiz gehört (erste = Standard)
  onAdd: (text: string, scope?: string) => void;
  onUpdate: (id: string, text: string) => void;
  onDelete: (id: string) => void;
}

// Notizen des Trainers: Liste mit Bearbeiten/Löschen und Eingabe für eine neue Notiz.
export default function NotesPanel({ title, hint, notes, context, scopes, onAdd, onUpdate, onDelete }: Props) {
  const [text, setText] = useState('');
  const [scope, setScope] = useState(scopes?.[0]?.id);
  const [editing, setEditing] = useState<{ id: string; text: string }>();

  return (
    <section className="panel notes-panel">
      <header className="panel-head">
        <h2>{title}</h2>
        <p className="muted small">{hint ?? 'Nur für dich sichtbar'}</p>
      </header>

      <form
        className="note-new"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          onAdd(text, scope);
          setText('');
        }}
      >
        <textarea
          rows={2}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Neue Notiz, z. B. Beobachtungen, Stärken, woran gearbeitet werden soll …"
          aria-label="Neue Notiz"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) e.currentTarget.form?.requestSubmit();
          }}
        />
        <div className="note-actions">
          {scopes && scopes.length > 1 && (
            <select value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Notiz gehört zu">
              {scopes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          )}
          <button className="btn-primary" disabled={!text.trim()}>
            Notiz speichern
          </button>
        </div>
      </form>

      {notes.length > 0 && (
        <ul className="note-list">
          {notes.map((n) => (
            <li key={n.id}>
              <p className="note-meta muted small">
                {[fmt.date(n.createdAt), fmt.time(n.createdAt), context?.(n)].filter(Boolean).join(' · ')}
              </p>
              {editing?.id === n.id ? (
                <form
                  className="note-edit"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (editing.text.trim()) onUpdate(n.id, editing.text);
                    setEditing(undefined);
                  }}
                >
                  <textarea
                    rows={3}
                    value={editing.text}
                    autoFocus
                    aria-label="Notiz bearbeiten"
                    onChange={(e) => setEditing({ id: n.id, text: e.target.value })}
                  />
                  <div className="note-actions">
                    <button type="button" className="link" onClick={() => setEditing(undefined)}>
                      Abbrechen
                    </button>
                    <button className="btn-primary">Speichern</button>
                  </div>
                </form>
              ) : (
                <>
                  <p className="note-text">{n.text}</p>
                  <div className="note-actions">
                    <button className="link" onClick={() => setEditing({ id: n.id, text: n.text })}>
                      Bearbeiten
                    </button>
                    <button className="link danger" onClick={() => confirm('Diese Notiz löschen?') && onDelete(n.id)}>
                      Löschen
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
