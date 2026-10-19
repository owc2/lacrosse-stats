import { dataSchema } from "../../server/validation";
import {
  useEffect,
  useState,
  useRef,
  useImperativeHandle,
  type Ref,
} from "react";
import { Backup } from "./Backup";
import { Plus, ArrowRight, Users, CalendarDays, Trash2 } from "lucide-react";
import { store, useData, sync } from "../store";
import { rosterTeams } from "../library-actions";
import { useAccount, openAccount } from "../account";
import {
  uid,
  playerPositions,
  sessionKind,
  type SessionKind,
  type Player,
} from "../model";
export function Setup({
  onGame,
  kind = "game",
  initialTeamId,
  onRosters,
  editorOnly = false,
  onSaved,
  onSavingChange,
  editorHandle,
}: {
  onGame: (id: string) => void;
  kind?: SessionKind;
  initialTeamId?: string;
  onRosters: () => void;
  editorOnly?: boolean;
  onSaved?: (message: string) => void;
  onSavingChange?: (saving: boolean) => void;
  editorHandle?: Ref<{ isDirty: () => boolean; save: () => Promise<void> }>;
}) {
  const practice = kind === "practice";
  const data = useData();
  const account = useAccount();
  const teams = rosterTeams(data);
  const [teamId, setTeamId] = useState(
    (initialTeamId || undefined) ??
      data.teams.find((t) =>
        data.players.some((p) => p.team_id === t.id && !p.opponent),
      )?.id ??
      data.games[0]?.team_id ??
      "",
  );
  const [message, setMessage] = useState("");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(editorOnly);
  const [draftName, setDraftName] = useState(() =>
    editorOnly
      ? (data.teams.find((t) => t.id === initialTeamId)?.name ?? "")
      : "",
  );
  const [draftPlayers, setDraftPlayers] = useState<Player[]>(() =>
    editorOnly
      ? data.players
          .filter((p) => p.team_id === initialTeamId && !p.opponent)
          .map((p) => ({ ...p }))
      : [],
  );
  const [saving, setSaving] = useState(false);
  const initialDraft = useRef({
    name: draftName,
    players: JSON.stringify(draftPlayers),
  });
  const playerForm = useRef<HTMLFormElement>(null);
  useImperativeHandle(editorHandle, () => ({
    isDirty: () => {
      const fields = playerForm.current
        ? new FormData(playerForm.current)
        : null;
      return (
        draftName !== initialDraft.current.name ||
        JSON.stringify(draftPlayers) !== initialDraft.current.players ||
        !!String(fields?.get("name") ?? "").trim() ||
        !!String(fields?.get("number") ?? "").trim()
      );
    },
    save: saveRoster,
  }));
  function editTeam() {
    setDraftName(data.teams.find((t) => t.id === teamId)?.name ?? "");
    setDraftPlayers(roster.map((p) => ({ ...p })));
    setEditing(true);
    setMessage("");
  }
  async function saveRoster() {
    setSaving(true);
    onSavingChange?.(true);
    setMessage("");
    try {
      const name = draftName.trim();
      if (!name) throw Error("Enter a team name.");
      let playersToSave = draftPlayers;
      const pending = playerForm.current
        ? new FormData(playerForm.current)
        : null;
      const pendingName = String(pending?.get("name") ?? "").trim(),
        pendingNumber = String(pending?.get("number") ?? "").trim();
      if (pendingName || pendingNumber) {
        if (!pendingName || !/^\d{1,3}$/.test(pendingNumber))
          throw Error(
            "Enter a player name and a 1–3 digit jersey number, or clear the unfinished player.",
          );
        if (draftPlayers.some((p) => p.number === pendingNumber))
          throw Error("That jersey number is already on this team.");
        playersToSave = [
          ...draftPlayers,
          {
            id: uid(),
            team_id: teamId,
            name: pendingName,
            number: pendingNumber,
            position: String(pending?.get("position")) as Player["position"],
            opponent: false,
          },
        ];
      }
      if (!playersToSave.length)
        throw Error("Add at least one player before saving.");
      store.update((d) => {
        if (!d.teams.some((t) => t.id === teamId))
          throw Error("This team is no longer available.");
        return dataSchema.parse({
          ...d,
          teams: d.teams.map((t) => (t.id === teamId ? { ...t, name } : t)),
          players: [
            ...d.players.filter((p) => p.team_id !== teamId || p.opponent),
            ...playersToSave,
          ],
        });
      });
      await sync();
      const savedMessage = account.user
        ? store.status() === "Saved to your account"
          ? "Roster saved to your account."
          : "Roster saved on this device. Account sync will retry when connected."
        : "Roster saved for this temporary session. Sign in to save it to your account.";
      setMessage(savedMessage);
      if (editorOnly) onSaved?.(savedMessage);
      else setEditing(false);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not save roster",
      );
    } finally {
      setSaving(false);
      onSavingChange?.(false);
    }
  }
  const creatingTeam = creating || !teamId;
  const roster = data.players.filter(
    (p) => p.team_id === teamId && !p.opponent,
  );
  useEffect(() => {
    if (creating || editorOnly) return;
    if (teamId && data.teams.some((t) => t.id === teamId)) return;
    setTeamId(teams[0]?.id ?? "");
  }, [teamId, data, creating, editorOnly]);
  function team(form: HTMLFormElement) {
    const f = new FormData(form),
      id = uid(),
      name = String(f.get("name")).trim();
    if (!name) return;
    store.update((d) => ({
      ...d,
      teams: [...d.teams, { id, name, created_at: new Date().toISOString() }],
    }));
    setTeamId(id);
    setCreating(false);
    setDraftName(name);
    setDraftPlayers([]);
    setEditing(true);
    setMessage(`${name} created. Add players, then save the roster.`);
    form.reset();
  }
  function player(form: HTMLFormElement) {
    const f = new FormData(form),
      number = String(f.get("number")).trim();
    if (draftPlayers.some((p) => p.number === number)) {
      setMessage("That jersey number is already on this team.");
      return;
    }
    if (!String(f.get("name")).trim()) {
      setMessage("Enter a player name.");
      return;
    }
    setDraftPlayers((players) => [
      ...players,
      {
        id: uid(),
        team_id: teamId,
        name: String(f.get("name")).trim(),
        number,
        position: String(f.get("position")) as Player["position"],
        opponent: false,
      },
    ]);
    form.reset();
    setMessage("Player added to draft. Save roster to keep your changes.");
  }
  function game(form: HTMLFormElement) {
    const f = new FormData(form),
      id = uid(),
      opponent_team_id = uid(),
      opponent = String(f.get("opponent")).trim();
    if (!opponent) {
      setMessage(
        practice ? "Enter a practice name." : "Enter an opponent name.",
      );
      return;
    }
    if (!data.teams.some((t) => t.id === teamId) || !roster.length) {
      setMessage("Choose a roster with at least one player.");
      return;
    }
    const numbers = practice
      ? []
      : String(f.get("numbers")).split(/[ ,]+/).filter(Boolean);
    if (numbers.some((n) => !/^\d{1,3}$/.test(n))) {
      setMessage("Opponent jerseys must be 1–3 digits, separated by commas.");
      return;
    }
    store.update((d) => ({
      ...d,
      teams: [
        ...d.teams,
        {
          id: opponent_team_id,
          name: opponent,
          created_at: new Date().toISOString(),
        },
      ],
      players: [
        ...d.players,
        ...[...new Set(numbers)].map((number) => ({
          id: uid(),
          team_id: opponent_team_id,
          name: `Opponent #${number}`,
          number,
          position: "Opponent" as const,
          opponent: true,
        })),
      ],
      games: [
        ...d.games,
        {
          id,
          team_id: teamId,
          opponent,
          opponent_team_id,
          kind,
          date: String(f.get("date")),
          location: String(f.get("location")).trim(),
        },
      ],
    }));
    onGame(id);
  }
  const editor = (
    <div id="team-editor">
      <h3>Edit team</h3>
      <fieldset
        disabled={saving}
        style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
      >
        <label>
          Team name
          <input
            name="team_name"
            maxLength={120}
            required
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
          />
        </label>
        <hr />
        <h3>Add a player</h3>
        <form
          ref={playerForm}
          onSubmit={(e) => {
            e.preventDefault();
            try {
              player(e.currentTarget);
            } catch (error) {
              setMessage(
                error instanceof Error
                  ? error.message
                  : "Could not save player",
              );
            }
          }}
        >
          <div className="form-row">
            <label className="short">
              Jersey
              <input
                name="number"
                inputMode="numeric"
                pattern="[0-9]{1,3}"
                required
                placeholder="11"
                maxLength={3}
              />
            </label>
            <label>
              Name
              <input
                name="name"
                placeholder="Player name"
                required
                maxLength={120}
              />
            </label>
          </div>
          <label>
            Position
            <select name="position" aria-label="Position">
              {playerPositions.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <button className="secondary">
            <Plus size={17} />
            Add player
          </button>
        </form>
        <div className="roster-list">
          {draftPlayers.map((p) => (
            <div key={p.id}>
              <span className="jersey small">{p.number}</span>
              <span>
                <strong>{p.name}</strong>
                <small>{p.position}</small>
              </span>
              <button
                className="icon-button"
                aria-label={`Remove ${p.name}`}
                disabled={data.events.some(
                  (e) =>
                    e.player_id === p.id ||
                    e.goalie_id === p.id ||
                    e.opponent_player_id === p.id,
                )}
                onClick={() =>
                  setDraftPlayers((players) =>
                    players.filter((x) => x.id !== p.id),
                  )
                }
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
      </fieldset>
    </div>
  );
  if (editorOnly)
    return (
      <>
        <p className="roster-message" role="status">
          {message}
        </p>
        {editor}
        <div className="team-editor-actions">
          <button
            className="primary"
            disabled={saving}
            onClick={() => void saveRoster()}
          >
            {saving ? "Saving…" : "Save roster"}
          </button>
        </div>
      </>
    );
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">A GOOD GAME STARTS HERE</span>
          <h1>{practice ? "Make practice count." : "Make it your team."}</h1>
          <p>
            {practice
              ? "Choose your roster and start a focused training session."
              : "A roster, an opponent, and you’re ready to go."}
          </p>
        </div>
      </div>
      <div className="setup-grid">
        <section className="card">
          <div className="section-title">
            <Users size={20} />
            <h2>Your team</h2>
          </div>
          <div className="school-roster-picker">
            <label>
              {account.user ? "Account roster" : "Temporary roster"}
              <select
                aria-label={
                  account.user ? "Account roster" : "Temporary roster"
                }
                disabled={saving}
                value={creatingTeam ? "__new__" : teamId}
                onChange={(e) => {
                  const isNew = e.target.value === "__new__";
                  setCreating(isNew);
                  setTeamId(isNew ? "" : e.target.value);
                  setEditing(false);
                  setMessage("");
                }}
              >
                <option value="__new__">Create a new team</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ·{" "}
                    {
                      data.players.filter(
                        (p) => p.team_id === t.id && !p.opponent,
                      ).length
                    }{" "}
                    players
                  </option>
                ))}
                {teamId &&
                  !teams.some((t) => t.id === teamId) &&
                  data.teams.some((t) => t.id === teamId) && (
                    <option value={teamId}>
                      {data.teams.find((t) => t.id === teamId)?.name} · 0
                      players
                    </option>
                  )}
              </select>
            </label>
            {!creatingTeam && (
              <button
                type="button"
                className="secondary"
                aria-expanded={editing}
                aria-controls="team-editor"
                disabled={saving}
                onClick={() => (editing ? void saveRoster() : editTeam())}
              >
                {saving ? "Saving…" : editing ? "Save roster" : "Edit team"}
              </button>
            )}
            {creatingTeam && (
              <>
                <p className="hint">
                  {account.user
                    ? "Choose a saved roster from your account. Add or upload rosters in My teams."
                    : "Sign in to choose your saved rosters, or create a temporary team below."}
                </p>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => (account.user ? onRosters() : openAccount())}
                >
                  {account.user
                    ? "Manage / upload rosters"
                    : "Sign in for saved rosters"}
                </button>
              </>
            )}
            <p className="roster-message" role="status">
              {message}
            </p>
          </div>
          {creatingTeam && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                try {
                  team(e.currentTarget);
                } catch (error) {
                  setMessage(
                    error instanceof Error
                      ? error.message
                      : "Could not save team",
                  );
                }
              }}
            >
              <label>
                Team name
                <input
                  name="name"
                  placeholder="e.g. Westfield Lacrosse"
                  required
                  maxLength={120}
                />
              </label>
              <button className="secondary">
                <Plus size={17} />
                Create team
              </button>
            </form>
          )}
          {!creatingTeam && teamId && editing && editor}
        </section>
        <section className="card">
          <div className="section-title">
            <CalendarDays size={20} />
            <h2>{practice ? "Start a practice" : "Start a game"}</h2>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              try {
                game(e.currentTarget);
              } catch (error) {
                setMessage(
                  error instanceof Error
                    ? error.message
                    : "Could not save game",
                );
              }
            }}
          >
            <label>
              {practice ? "Practice name" : "Opponent"}
              <input
                name="opponent"
                required
                maxLength={120}
                placeholder={
                  practice ? "e.g. Shooting reps" : "Who are we playing?"
                }
              />
            </label>
            <div className="form-row">
              <label>
                Date
                <input
                  type="date"
                  name="date"
                  defaultValue={new Date().toISOString().slice(0, 10)}
                  required
                />
              </label>
              <label>
                Location
                <input
                  name="location"
                  maxLength={200}
                  placeholder="Home field"
                />
              </label>
            </div>
            {!practice && (
              <>
                <label>
                  Opponent jerseys <span className="muted">· optional</span>
                  <input name="numbers" placeholder="4, 12, 22" />
                </label>
                <p className="hint">
                  Your players stay selected for defensive events. Opponent
                  jerseys are optional context.
                </p>
              </>
            )}
            <button
              className="primary"
              disabled={
                creatingTeam || editing || saving || !teamId || !roster.length
              }
            >
              Start tracking
              <ArrowRight size={18} />
            </button>
            {editing && (
              <p className="hint">Save your roster changes before starting.</p>
            )}
            {!roster.length && (
              <p className="hint">
                Add a team and at least one player to begin.
              </p>
            )}
          </form>
          {data.games.some((g) => sessionKind(g) === kind) && (
            <>
              <hr />
              <h3>{practice ? "Previous practices" : "Previous games"}</h3>
              {data.games
                .filter((g) => sessionKind(g) === kind)
                .map((g) => (
                  <button
                    className="game-row"
                    key={g.id}
                    onClick={() => onGame(g.id)}
                  >
                    <span>
                      <strong>
                        {practice ? "" : "vs. "}
                        {g.opponent}
                      </strong>
                      <small>
                        {g.date} · {g.location || "Location not set"}
                      </small>
                    </span>
                    <ArrowRight size={17} />
                  </button>
                ))}
            </>
          )}
        </section>
      </div>
      <Backup />
    </>
  );
}
