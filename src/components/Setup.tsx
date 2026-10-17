import { useState } from "react";
import { Backup } from "./Backup";
import { Plus, ArrowRight, Users, CalendarDays, Trash2 } from "lucide-react";
import { store, useData } from "../store";
import { schoolRosters, applySchoolRoster } from "../data/rosters";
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
}: {
  onGame: (id: string) => void;
  kind?: SessionKind;
  initialTeamId?: string;
}) {
  const practice = kind === "practice";
  const data = useData();
  const [teamId, setTeamId] = useState(
    (initialTeamId || undefined) ??
      data.teams.find((t) =>
        data.players.some((p) => p.team_id === t.id && !p.opponent),
      )?.id ??
      data.games[0]?.team_id ??
      "",
  );
  const [schoolId, setSchoolId] = useState(
    () =>
      schoolRosters.find(
        (s) => s.teamName === data.teams.find((t) => t.id === teamId)?.name,
      )?.id ?? "",
  );
  const [message, setMessage] = useState("");
  const roster = data.players.filter(
    (p) => p.team_id === teamId && !p.opponent,
  );
  function selectSchool(id: string) {
    if (!id) {
      setSchoolId("");
      setTeamId("");
      setMessage("");
      return;
    }
    const school = schoolRosters.find((s) => s.id === id);
    if (!school) return;
    try {
      const result = applySchoolRoster(store.get(), school);
      store.update(() => result.data);
      setSchoolId(id);
      setTeamId(result.teamId);
      setMessage(
        `${school.school}: ${result.added} players added, ${result.updated} updated.${result.conflicts.length ? " Jersey conflicts kept unchanged: " + result.conflicts.join("; ") : ""}`,
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not load this roster",
      );
    }
  }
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
    setSchoolId("");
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
              School
              <select
                aria-label="School"
                value={schoolId}
                onChange={(e) => selectSchool(e.target.value)}
              >
                <option value="">Custom team · enter manually</option>
                {schoolRosters.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.school} · Men's Lacrosse · {s.season}
                  </option>
                ))}
              </select>
            </label>
            {schoolId ? (
              <>
                <p className="hint">
                  {schoolRosters.find((s) => s.id === schoolId)?.players.length}{" "}
                  players · 2027 supplied roster. Existing players and events
                  are kept.
                </p>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => selectSchool(schoolId)}
                >
                  Update school roster
                </button>
                <p className="hint">
                  SSDM: short-stick midfield · LSM: long-stick midfield · F/O:
                  faceoff.
                </p>
              </>
            ) : (
              <p className="hint">
                Choose a school to load its roster automatically, or create your
                own team below.
              </p>
            )}
            <p className="roster-message" role="status">
              {message}
            </p>
          </div>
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
          {data.teams.filter(
            (t) => !data.games.some((g) => g.opponent_team_id === t.id),
          ).length > 0 && (
            <label>
              Active team
              <select
                value={teamId}
                onChange={(e) => {
                  setTeamId(e.target.value);
                  setSchoolId(
                    schoolRosters.find(
                      (s) =>
                        s.teamName ===
                        data.teams.find((t) => t.id === e.target.value)?.name,
                    )?.id ?? "",
                  );
                }}
              >
                <option value="">Choose a team</option>
                {data.teams
                  .filter(
                    (t) => !data.games.some((g) => g.opponent_team_id === t.id),
                  )
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {teamId && (
            <>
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
                  <select name="position">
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
                      disabled={data.events.some((e) => e.player_id === p.id)}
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
            </>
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
            <button className="primary" disabled={!teamId || !roster.length}>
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
