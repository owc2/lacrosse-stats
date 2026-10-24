import { useDialogMotion } from "../motion";
import { Setup } from "./Setup";
import { deleteGames, deleteRoster, rosterTeams } from "../library-actions";
import { RosterImport } from "./RosterImport";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Upload, Users, CalendarDays, X } from "lucide-react";
import { store, useData } from "../store";
import { importSpreadsheet, mergeImport } from "../import";
import { sessionKind, type Data } from "../model";
export function MyGames({
  onAnalyze,
  onTrack,
  onDownload,
}: {
  onAnalyze: (id: string) => void;
  onTrack: (id: string) => void;
  onDownload: (id: string) => void;
}) {
  const data = useData();
  const [pending, setPending] = useState<Data | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const sessions = [...data.games].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <section className="library-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">YOUR ACCOUNT LIBRARY</span>
          <h1>My games</h1>
          <p>Recorded games and practices, saved to your account.</p>
        </div>
        <label className="secondary import-spreadsheet">
          <Upload size={17} />
          {busy ? "Reading…" : "Import spreadsheet"}
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            disabled={busy}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              setError("");
              setMessage("");
              setPending(null);
              setBusy(true);
              try {
                if (file.size > 8 * 1024 * 1024)
                  throw Error("Spreadsheet exceeds 8 MB.");
                setPending(await importSpreadsheet(await file.arrayBuffer()));
              } catch (e) {
                setError(
                  e instanceof Error
                    ? e.message
                    : "Unable to import spreadsheet",
                );
              } finally {
                setBusy(false);
              }
            }}
          />
        </label>
      </div>
      <p className="hint">
        Import a Lacrosse Stats XLSX workbook or raw Events CSV. Summary-only
        spreadsheets cannot recreate event analysis. Imports add a copy and
        leave existing recordings intact.
      </p>
      {pending && (
        <div className="card import-preview">
          <h2>Ready to import</h2>
          <p>
            {pending.games.length} recordings · {pending.players.length} players
            · {pending.events.length} events
          </p>
          <p>
            {pending.games.map((g) => `${g.opponent} (${g.date})`).join(", ")}
          </p>
          <div className="import-actions">
            <button
              className="primary"
              onClick={() => {
                try {
                  store.update((d) => mergeImport(d, pending));
                  setMessage(
                    `Imported ${pending.games.length} recording${pending.games.length === 1 ? "" : "s"}.`,
                  );
                  setPending(null);
                } catch (e) {
                  setError(
                    e instanceof Error ? e.message : "Unable to save import",
                  );
                }
              }}
            >
              Add to my games
            </button>
            <button className="secondary" onClick={() => setPending(null)}>
              Cancel import
            </button>
          </div>
        </div>
      )}
      <p role="alert" className="account-error">
        {error}
      </p>
      <p role="status">{message}</p>
      <div className="library-rows">
        {sessions.map((g) => {
          const es = data.events.filter((e) => e.game_id === g.id),
            shots = es.filter((e) => e.side === "offense" && e.type === "shot"),
            goals = shots.filter((e) => e.result === "goal").length;
          return (
            <article className="card library-row" key={g.id}>
              <button
                className="library-row-main"
                onClick={() => onAnalyze(g.id)}
                aria-label={`Analyze ${g.opponent}`}
              >
                <span className="session-tag">
                  {sessionKind(g) === "practice" ? "Practice" : "Game"}
                </span>
                <span className="library-row-title">
                  <strong>{g.opponent}</strong>
                  <span>
                    {data.teams.find((t) => t.id === g.team_id)?.name}
                  </span>
                </span>
                <span className="library-row-meta">
                  <CalendarDays size={14} />
                  {g.date}
                  {g.location && ` · ${g.location}`}
                </span>
                <span className="library-row-meta">
                  {es.length} events · {shots.length} shots · {goals} goals
                </span>
                <ArrowRight size={18} />
              </button>
              <button
                className="text-button"
                onClick={() => onDownload(g.id)}
                aria-label={`Download ${g.opponent}`}
              >
                Download
              </button>
              <button
                className="text-button recording-track"
                onClick={() => onTrack(g.id)}
              >
                Open tracker
              </button>
              <button
                className="text-button"
                aria-label={`Delete ${g.opponent}`}
                onClick={() => {
                  if (
                    window.confirm(
                      `Delete ${g.opponent} and its ${es.length} events? This cannot be undone.`,
                    )
                  ) {
                    try {
                      store.update((d) => deleteGames(d, new Set([g.id])));
                    } catch (e) {
                      setError(
                        e instanceof Error ? e.message : "Unable to delete",
                      );
                    }
                  }
                }}
              >
                Delete
              </button>
            </article>
          );
        })}
      </div>
      {!sessions.length && (
        <div className="card library-empty">
          <h2>No recordings yet.</h2>
          <p>
            Use New + to record a game or practice, or import a saved
            spreadsheet.
          </p>
        </div>
      )}
    </section>
  );
}
export function MyTeams() {
  const data = useData();
  const [adding, setAdding] = useState(false),
    [error, setError] = useState("");
  const own = rosterTeams(data);
  const [editingId, setEditingId] = useState(""),
    [savedMessage, setSavedMessage] = useState("");
  return (
    <section className="library-page">
      <span className="eyebrow">YOUR ACCOUNT LIBRARY</span>
      <div className="page-heading">
        <h1>My teams</h1>
        <button className="primary" onClick={() => setAdding(true)}>
          Add new roster +
        </button>
      </div>
      {adding && <RosterImport onClose={() => setAdding(false)} />}
      <p role="status">{savedMessage}</p>
      {editingId && (
        <RosterEditorDialog
          key={editingId}
          teamId={editingId}
          onClose={() => setEditingId("")}
          onSaved={(message) => {
            setSavedMessage(message);
            setEditingId("");
          }}
        />
      )}
      <p role="alert" className="account-error">
        {error}
      </p>
      <p>
        Your teams and imported rosters. Historical creation dates are shown
        only when recorded.
      </p>
      <div className="library-rows">
        {own.map((t) => {
          const players = data.players.filter(
              (p) => p.team_id === t.id && !p.opponent,
            ),
            sessions = data.games.filter((g) => g.team_id === t.id);
          return (
            <article className="card library-row" key={t.id}>
              <button
                className="library-row-main"
                onClick={() => {
                  setSavedMessage("");
                  setEditingId(t.id);
                }}
                aria-label={`Open team ${t.name}`}
              >
                <span className="team-avatar">
                  <Users size={22} />
                </span>
                <span className="library-row-title">
                  <strong>{t.name}</strong>
                  <span>
                    {players.length} players · {sessions.length} recordings
                  </span>
                </span>
                <span className="library-row-meta">
                  Created{" "}
                  {t.created_at
                    ? new Date(t.created_at).toLocaleDateString()
                    : "not recorded"}
                </span>
                <ArrowRight size={18} />
              </button>
              <button
                className="text-button"
                aria-label={`Delete roster ${t.name}`}
                onClick={() => {
                  const count = data.games.filter(
                    (g) => g.team_id === t.id || g.opponent_team_id === t.id,
                  ).length;
                  if (
                    window.confirm(
                      `Delete ${t.name}, its ${players.length} players and ${count} linked recordings with all their events? This cannot be undone.`,
                    )
                  ) {
                    try {
                      store.update((d) => deleteRoster(d, t.id));
                    } catch (e) {
                      setError(
                        e instanceof Error ? e.message : "Unable to delete",
                      );
                    }
                  }
                }}
              >
                Delete roster
              </button>
            </article>
          );
        })}
      </div>
      {!own.length && (
        <div className="card library-empty">
          <h2>No teams yet.</h2>
          <p>Add or import a team when starting a recording.</p>
        </div>
      )}
    </section>
  );
}

function RosterEditorDialog({
  teamId,
  onClose,
  onSaved,
}: {
  teamId: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeAnimated = useDialogMotion(dialog);
  const close = () => closeAnimated(onClose);
  const [saving, setSaving] = useState(false);
  const editorHandle = useRef<{
    isDirty: () => boolean;
    save: () => Promise<void>;
  }>(null);
  const [confirming, setConfirming] = useState(false);
  function requestClose() {
    if (saving) return;
    if (editorHandle.current?.isDirty()) setConfirming(true);
    else close();
  }
  useEffect(() => {
    const node = dialog.current;
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    node?.showModal();
    return () => {
      node?.close();
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="modal roster-editor-modal"
      aria-labelledby="roster-editor-title"
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
    >
      <div className="section-title">
        <h2 id="roster-editor-title">Edit roster</h2>
        <button
          className="icon-button"
          aria-label="Close roster editor"
          disabled={saving}
          onClick={requestClose}
        >
          <X size={20} />
        </button>
      </div>
      <Setup
        initialTeamId={teamId}
        editorOnly
        onGame={() => {}}
        onRosters={() => {}}
        onSaved={(message) => closeAnimated(() => onSaved(message))}
        onSavingChange={setSaving}
        editorHandle={editorHandle}
      />
      {confirming && (
        <UnsavedRosterPrompt
          onExit={close}
          onSave={() => {
            setConfirming(false);
            void editorHandle.current?.save();
          }}
          onDismiss={() => setConfirming(false)}
        />
      )}
    </dialog>
  );
}
function UnsavedRosterPrompt({
  onSave,
  onExit,
  onDismiss,
}: {
  onSave: () => void;
  onExit: () => void;
  onDismiss: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeAnimated = useDialogMotion(dialog);
  useEffect(() => {
    const node = dialog.current;
    const focus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    node?.showModal();
    return () => {
      node?.close();
      if (focus?.isConnected) focus.focus();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="modal unsaved-roster-prompt"
      role="alertdialog"
      aria-labelledby="unsaved-roster-title"
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        closeAnimated(onDismiss);
      }}
    >
      <h2 id="unsaved-roster-title">Unsaved Changes Were Made</h2>
      <div className="unsaved-roster-actions">
        <button
          className="primary unsaved-roster-save"
          onClick={() => closeAnimated(onSave)}
        >
          Save
        </button>
        <button
          className="secondary unsaved-roster-exit"
          onClick={() => closeAnimated(onExit)}
        >
          Exit
        </button>
      </div>
    </dialog>
  );
}
