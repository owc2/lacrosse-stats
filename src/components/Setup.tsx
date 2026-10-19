import { useEffect, useState } from "react";
import { Backup } from "./Backup";
import { Plus, ArrowRight, Users, CalendarDays, Trash2 } from "lucide-react";
import { store, useData } from "../store";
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
}: {
  onGame: (id: string) => void;
  kind?: SessionKind;
  initialTeamId?: string;
  onRosters: () => void;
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
  const [editing, setEditing] = useState(false);
  const creatingTeam = creating || !teamId;
  const roster = data.players.filter(
    (p) => p.team_id === teamId && !p.opponent,
  );
  useEffect(() => {
    if (creating) return;
    if (teamId && data.teams.some((t) => t.id === teamId)) return;
    setTeamId(teams[0]?.id ?? "");
  }, [teamId, data, creating]);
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
    setEditing(true);
    setMessage(`${name} created.`);
    form.reset();
  }
  function player(form: HTMLFormElement) {
    const f = new FormData(form),
      number = String(f.get("number")).trim();
    if (roster.some((p) => p.number === number)) {
      setMessage("That jersey number is already on this team.");
      return;
    }
    if (!String(f.get("name")).trim()) {
      setMessage("Enter a player name.");
      return;
    }
    store.update((d) => ({
      ...d,
      players: [
        ...d.players,
        {
          id: uid(),
          team_id: teamId,
          name: String(f.get("name")).trim(),
          number,
          position: String(f.get("position")) as Player["position"],
          opponent: false,
        },
      ],
    }));
    form.reset();
    setMessage("Player added.");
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
                onClick={() => setEditing(!editing)}
              >
                {editing ? "Done editing" : "Edit team"}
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
          {!creatingTeam && teamId && editing && (
            <div id="team-editor">
              <h3>Edit team</h3>
              <form
                key={teamId}
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = String(
                    new FormData(e.currentTarget).get("team_name"),
                  ).trim();
                  if (!name) return;
                  try {
                    store.update((d) => ({
                      ...d,
                      teams: d.teams.map((t) =>
                        t.id === teamId ? { ...t, name } : t,
                      ),
                    }));
                    setMessage("Team name saved.");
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
                    name="team_name"
                    maxLength={120}
                    required
                    defaultValue={data.teams.find((t) => t.id === teamId)?.name}
                  />
                </label>
                <button className="secondary">Save team name</button>
              </form>
              <hr />
              <h3>Add a player</h3>
              <form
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
                {roster.map((p) => (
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
                        store.update((d) => ({
                          ...d,
                          players: d.players.filter((x) => x.id !== p.id),
                        }))
                      }
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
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
              disabled={creatingTeam || !teamId || !roster.length}
            >
              Start tracking
              <ArrowRight size={18} />
            </button>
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
