import { useDialogMotion } from "../motion";
import { useEffect, useRef, useState } from "react";
import {
  Crosshair,
  MoveUpRight,
  GitMerge,
  Undo2,
  Video,
  Check,
  Clock3,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { store, useData } from "../store";
import {
  uid,
  label,
  eventLabel,
  needsLocation,
  gameEventTypes,
  shotTypes,
  results,
  situations,
  sessionKind,
  type Play,
} from "../model";
import { Diagram } from "./Diagram";
type Point = { x: number; y: number };
export function Tracker({ gameId }: { gameId: string }) {
  const data = useData(),
    game = data.games.find((g) => g.id === gameId)!;
  const practice = sessionKind(game) === "practice";
  const roster = data.players.filter(
    (p) => p.team_id === game.team_id && !p.opponent,
  );
  const opponents = data.players.filter(
    (p) => p.team_id === game.opponent_team_id,
  );
  const [player, setPlayer] = useState(roster[0]?.id ?? ""),
    [playerSearch, setPlayerSearch] = useState(""),
    [side, setSide] = useState<Play["side"]>("offense"),
    [type, setType] = useState<Play["type"]>("shot"),
    [result, setResult] = useState<Play["result"]>(null),
    [field, setField] = useState<Point | null>(null),
    [goal, setGoal] = useState<Point | null>(null),
    [shotType, setShotType] =
      useState<NonNullable<Play["shot_type"]>>("overhand"),
    [situation, setSituation] = useState<Play["situation"]>("even"),
    [period, setPeriod] = useState(1),
    [clock, setClock] = useState("15:00"),
    [beat, setBeat] = useState<boolean | null>(null),
    [opponent, setOpponent] = useState(""),
    [goalie, setGoalie] = useState(""),
    [notice, setNotice] = useState(""),
    [videoUrl, setVideoUrl] = useState(""),
    [editing, setEditing] = useState<Play | null>(null);
  const video = useRef<HTMLVideoElement>(null),
    videoTime = useRef<number | null>(null),
    noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const events = data.events.filter((e) => e.game_id === gameId);
  const selected = roster.find((p) => p.id === player);
  const normalize = (value: string) =>
    value.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase();
  const searchTerms = normalize(playerSearch)
    .replace(/#/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const visibleRoster = practice
    ? roster.filter((p) =>
        searchTerms.every((term) =>
          normalize(`${p.name} ${p.number}`).includes(term),
        ),
      )
    : roster;
  function say(s: string) {
    setNotice(s);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(""), 4000);
  }
  function reset() {
    setResult(null);
    setField(null);
    setGoal(null);
    videoTime.current = null;
  }
  const locationRequired = needsLocation(type);
  const ready =
    !!player &&
    (!locationRequired || !!field) &&
    (type !== "shot" || (!!goal && !!result));
  function save() {
    if (!ready) return;
    if (!/^\d{1,3}:[0-5]\d$/.test(clock)) {
      say("Use a clock like 12:30.");
      return;
    }
    const e: Play = {
      id: uid(),
      game_id: gameId,
      team_id: game.team_id,
      player_id: player,
      opponent_player_id: opponent || null,
      goalie_id: side === "defense" && type === "shot" ? goalie || null : null,
      side,
      type,
      period,
      clock,
      video_time: videoTime.current ?? video.current?.currentTime ?? null,
      field_x: locationRequired ? field!.x : null,
      field_y: locationRequired ? field!.y : null,
      goal_x: type === "shot" ? (goal?.x ?? null) : null,
      goal_y: type === "shot" ? (goal?.y ?? null) : null,
      shot_type: type === "shot" ? shotType : null,
      result: type === "shot" ? result : null,
      situation,
      beat_defender: type === "dodge" ? beat : null,
      notes: "",
      created_at: new Date().toISOString(),
    };
    try {
      store.update((d) => ({ ...d, events: [...d.events, e] }));
      reset();
      say(`${eventLabel(type)} saved for #${selected?.number}`);
    } catch {
      say("Storage is full. Export your data before continuing.");
    }
  }
  function chooseField(p: Point) {
    videoTime.current = video.current?.currentTime ?? null;
    setField(p);
  }
  function undo() {
    const last = events.at(-1);
    if (last) {
      store.update((d) => ({
        ...d,
        events: d.events.filter((e) => e.id !== last.id),
      }));
      say("Last event removed.");
    }
  }
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLElement &&
        e.target.closest('input,select,textarea,video,[role="dialog"]')
      )
        return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = ({ s: "shot", d: "dodge", p: "pick" } as const)[
        e.key.toLowerCase() as "s" | "d" | "p"
      ];
      if (t) {
        e.preventDefault();
        setType(t);
        reset();
      }
      if (e.key === "Escape") reset();
      if (e.key.toLowerCase() === "u") {
        e.preventDefault();
        undo();
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  useEffect(
    () => () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    },
    [videoUrl],
  );
  const sidebar = (
    <aside>
      <section className="card player-card">
        <div className="section-title">
          <h2>{side === "defense" ? "Select defender" : "Select player"}</h2>
          <span className="badge">
            {roster.length} {roster.length === 1 ? "player" : "players"}
          </span>
        </div>
        <p className="hint">Who’s making the play?</p>
        {practice && (
          <>
            <label className="player-search">
              Search players
              <input
                type="search"
                value={playerSearch}
                onChange={(e) => setPlayerSearch(e.target.value)}
                placeholder="Name or jersey number"
                autoComplete="off"
                aria-describedby="player-search-results"
              />
            </label>
            <p
              className="hint player-search-results"
              id="player-search-results"
              role="status"
            >
              {visibleRoster.length} of {roster.length}{" "}
              {roster.length === 1 ? "player" : "players"}
            </p>
          </>
        )}
        <div className="player-grid">
          {visibleRoster.map((p) => (
            <button
              aria-label={`Select ${p.name}, jersey ${p.number}`}
              aria-pressed={player === p.id}
              className={player === p.id ? "selected" : ""}
              key={p.id}
              onClick={() => setPlayer(p.id)}
            >
              <strong>{p.number}</strong>
              <span>{p.name.split(" ").at(-1)}</span>
            </button>
          ))}
        </div>
        {practice && visibleRoster.length === 0 && (
          <div className="player-search-empty">
            <p>No matching players.</p>
            <button className="text-button" onClick={() => setPlayerSearch("")}>
              Clear search
            </button>
          </div>
        )}
        <div className="selected-player">
          <span className="live-dot" />
          <strong>{selected?.name}</strong>
          <small>{selected?.position}</small>
        </div>
        {side === "defense" && type === "shot" && (
          <label>
            Goalie involved
            <select
              aria-label="Goalie involved"
              value={goalie}
              onChange={(e) => setGoalie(e.target.value)}
            >
              <option value="">Not tagged</option>
              {roster
                .filter((p) => p.position === "Goalie")
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    #{p.number} · {p.name}
                  </option>
                ))}
            </select>
          </label>
        )}
        {side === "defense" && opponents.length > 0 && (
          <label>
            Opponent attacker
            <select
              value={opponent}
              onChange={(e) => setOpponent(e.target.value)}
            >
              <option value="">Not tagged</option>
              {opponents.map((p) => (
                <option key={p.id} value={p.id}>
                  #{p.number}
                </option>
              ))}
            </select>
          </label>
        )}
      </section>
      <section className="card event-card">
        <div className="section-title">
          <h2>{practice ? "Practice timeline" : "Game timeline"}</h2>
          <span className="badge">{events.length}</span>
        </div>
        <button className="undo" disabled={!events.length} onClick={undo}>
          <Undo2 size={16} />
          Undo last event<kbd>U</kbd>
        </button>
        <div className="event-list">
          {events.length === 0 ? (
            <div className="empty-state">
              <Clock3 size={25} />
              <h3>Your first play awaits.</h3>
              <p>Select a player and tap the field.</p>
            </div>
          ) : (
            [...events].reverse().map((e) => (
              <div className="event-row" key={e.id}>
                <button
                  className="event-jump"
                  onClick={() => {
                    if (e.video_time !== null && video.current) {
                      video.current.currentTime = e.video_time;
                      video.current.scrollIntoView({
                        behavior: "smooth",
                        block: "center",
                      });
                    } else setEditing(e);
                  }}
                >
                  <span
                    className={`event-dot ${e.result === "goal" ? "scored" : ""}`}
                  />
                  <span>
                    <strong>
                      #{data.players.find((p) => p.id === e.player_id)?.number}{" "}
                      · {eventLabel(e.type)}
                      {e.side === "defense" && needsLocation(e.type)
                        ? e.type === "shot"
                          ? " against"
                          : " defended"
                        : ""}
                    </strong>
                    <small>
                      {practice ? "Set " : "Q"}
                      {e.period} · {e.clock}{" "}
                      {e.result ? `· ${label(e.result)}` : ""}
                    </small>
                  </span>
                </button>
                <button
                  className="icon-button"
                  aria-label={`Edit ${eventLabel(e.type).toLowerCase()} event`}
                  onClick={() => setEditing(e)}
                >
                  <Pencil size={14} />
                </button>
              </div>
            ))
          )}
        </div>
      </section>
      <p className="keyboard-hint">
        S shot · D dodge · P pick · U undo · Esc clear
      </p>
    </aside>
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            {practice ? "PRACTICE" : "GAME DAY"} · {game.date}
          </span>
          <h1>
            {data.teams.find((t) => t.id === game.team_id)?.name}{" "}
            <span className="muted">{practice ? "·" : "vs."}</span>{" "}
            {game.opponent}
          </h1>
          <p>
            {game.location || (practice ? "Practice tracker" : "Game tracker")}{" "}
            <span className="dot">·</span>{" "}
            {practice
              ? "Every rep. A clearer picture."
              : "Every play. A clearer picture."}
          </p>
        </div>
        <label className="secondary video-load">
          <Video size={18} />
          {videoUrl
            ? "Change video"
            : practice
              ? "Load practice video"
              : "Load game video"}
          <input
            type="file"
            accept="video/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setVideoUrl(URL.createObjectURL(f));
            }}
          />
        </label>
      </div>
      <div className={`tracker-layout ${practice ? "practice-tracker" : ""}`}>
        {practice && sidebar}
        <div>
          <section className="card tracker-card">
            <div className="tracker-top">
              <div className="segmented">
                <button
                  aria-pressed={side === "offense"}
                  className={side === "offense" ? "active" : ""}
                  onClick={() => {
                    setSide("offense");
                    reset();
                  }}
                >
                  Offense
                </button>
                <button
                  aria-pressed={side === "defense"}
                  className={side === "defense" ? "active" : ""}
                  onClick={() => {
                    setSide("defense");
                    reset();
                  }}
                >
                  Defense
                </button>
              </div>
              <div className="clock-controls">
                <label>
                  <span>{practice ? "Set" : "Period"}</span>
                  <select
                    aria-label={practice ? "Practice set" : "Period"}
                    value={period}
                    onChange={(e) => setPeriod(+e.target.value)}
                  >
                    {Array.from({ length: 12 }, (_, i) => (
                      <option key={i} value={i + 1}>
                        {practice
                          ? `Set ${i + 1}`
                          : i < 4
                            ? `Q${i + 1}`
                            : `OT${i - 3}`}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Clock</span>
                  <input
                    aria-label="Game clock"
                    value={clock}
                    onChange={(e) => setClock(e.target.value)}
                    inputMode="numeric"
                    maxLength={6}
                  />
                </label>
              </div>
            </div>
            <div className="event-types">
              {(
                [
                  ["shot", Crosshair, "S"],
                  ["dodge", MoveUpRight, "D"],
                  ["pick", GitMerge, "P"],
                ] as const
              ).map(([t, Icon, key]) => (
                <button
                  key={t}
                  className={type === t ? "selected" : ""}
                  aria-pressed={type === t}
                  onClick={() => {
                    setType(t);
                    reset();
                  }}
                >
                  <Icon size={21} />
                  <span>
                    {label(t)}
                    {side === "defense"
                      ? t === "shot"
                        ? " against"
                        : " defended"
                      : ""}
                  </span>
                  <kbd>{key}</kbd>
                </button>
              ))}
            </div>
            {!practice && (
              <div className="game-stat-options">
                <h3>
                  Game stats <span className="hint">· no location needed</span>
                </h3>
                <div className="chips">
                  {gameEventTypes.map((t) => (
                    <button
                      key={t}
                      aria-pressed={type === t}
                      className={type === t ? "chosen" : ""}
                      onClick={() => {
                        setType(t);
                        reset();
                        videoTime.current = video.current?.currentTime ?? null;
                      }}
                    >
                      {eventLabel(t)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {locationRequired ? (
              <>
                <div className="step-title">
                  <span className="step-number">1</span>
                  <h3>
                    {field ? "Field location selected" : "Where did it happen?"}
                  </h3>
                  <span className="hint">Tap the field</span>
                </div>
                <Diagram onPick={chooseField} point={field} />
              </>
            ) : (
              <div className="quick-stat-summary">
                <h3>{eventLabel(type)}</h3>
                <p>
                  {selected
                    ? `#${selected.number} · ${selected.name}`
                    : "Select a player"}{" "}
                  · Q{period} · {clock}
                </p>
                <p className="hint">
                  No field or goal location needed. Review the player and clock,
                  then Save event.
                </p>
              </div>
            )}
            {type === "shot" && (
              <div className="shot-detail">
                <div className="goal-panel">
                  <div className="step-title">
                    <span className="step-number">2</span>
                    <h3>Place the shot</h3>
                  </div>
                  <Diagram goal onPick={setGoal} point={goal} />
                  <p className="hint">Goal face · viewed by the shooter</p>
                </div>
                <div className="shot-options">
                  <h3>Shot type</h3>
                  <div className="chips">
                    {shotTypes.map((t) => (
                      <button
                        key={t}
                        className={shotType === t ? "chosen" : ""}
                        aria-pressed={shotType === t}
                        onClick={() => setShotType(t)}
                      >
                        {label(t)}
                      </button>
                    ))}
                  </div>
                  <label>
                    Situation
                    <select
                      value={situation}
                      onChange={(e) =>
                        setSituation(e.target.value as Play["situation"])
                      }
                    >
                      {situations.map((s) => (
                        <option key={s} value={s}>
                          {label(s)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <h3>
                    Result{" "}
                    <span className="hint">· choose, then Save event</span>
                  </h3>
                  <div className="results">
                    {results.map((r) => (
                      <button
                        key={r}
                        disabled={!field || !goal}
                        className={result === r ? "chosen" : ""}
                        aria-pressed={result === r}
                        onClick={() => setResult(r)}
                      >
                        {r === "goal" && <Check size={16} />} {label(r)}
                      </button>
                    ))}
                  </div>
                  <p className="hint">
                    {!field
                      ? "Select a field location to begin."
                      : !goal
                        ? "Now tap the goal to place your shot."
                        : "Choose a result, then press Save event."}
                  </p>
                </div>
              </div>
            )}
            {type === "dodge" && (
              <label>
                Beat defender{" "}
                <select
                  value={beat === null ? "" : String(beat)}
                  onChange={(e) =>
                    setBeat(
                      e.target.value === "" ? null : e.target.value === "true",
                    )
                  }
                >
                  <option value="">Not tagged</option>
                  <option value="true">Yes</option>
                  <option value="false">No</option>
                </select>
                <span className="hint">Optional. Set before saving.</span>
              </label>
            )}
            <div className="tracker-footer">
              <span>
                <span className="live-dot" />
                {ready
                  ? "Ready to save"
                  : "Choose the player and event details"}
              </span>
              <button
                className="primary save-event"
                disabled={!ready}
                onClick={save}
              >
                <Check size={18} />
                Save event
              </button>
              <button className="text-button" onClick={reset}>
                Clear selection
              </button>
            </div>
          </section>
          {videoUrl && (
            <section className="card video-card">
              <div className="section-title">
                <Video size={18} />
                <h2>{practice ? "Practice film" : "Game film"}</h2>
                <button
                  className="icon-button"
                  aria-label="Close video"
                  onClick={() => setVideoUrl("")}
                >
                  <X size={18} />
                </button>
              </div>
              <video ref={video} src={videoUrl} controls playsInline />
              <p className="hint">
                Video stays on your device. Timestamp captured when you tap the
                field or select a game stat; click an event to jump back.
              </p>
            </section>
          )}
        </div>
        {!practice && sidebar}
      </div>
      <div className={`toast ${notice ? "visible" : ""}`} role="status">
        {notice && (
          <>
            <Check size={16} />
            {notice}
          </>
        )}
      </div>
      {editing && <EditEvent play={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
function EditEvent({ play, onClose }: { play: Play; onClose: () => void }) {
  const [e, setE] = useState(play),
    [error, setError] = useState("");
  const data = useData();
  const dialog = useRef<HTMLDialogElement>(null);
  const closeAnimated = useDialogMotion(dialog);
  const close = () => closeAnimated(onClose);
  useEffect(() => {
    dialog.current?.showModal();
    const previous = document.activeElement;
    return () => {
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);
  const change = <K extends keyof Play>(k: K, v: Play[K]) =>
    setE((x) => ({ ...x, [k]: v }));
  return (
    <dialog
      ref={dialog}
      className="modal"
      aria-labelledby="event-editor-title"
      onCancel={(ev) => {
        ev.preventDefault();
        close();
      }}
      onClick={(ev) => {
        if (ev.target === dialog.current) close();
      }}
    >
      <div className="section-title">
        <h2 id="event-editor-title">Edit {eventLabel(e.type).toLowerCase()}</h2>
        <button
          className="icon-button"
          aria-label="Close editor"
          onClick={close}
        >
          <X size={20} />
        </button>
      </div>
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          if (!/^\d{1,3}:[0-5]\d$/.test(e.clock)) {
            setError("Clock must be minutes:seconds.");
            return;
          }
          store.update((d) => ({
            ...d,
            events: d.events.map((p) => (p.id === e.id ? e : p)),
          }));
          close();
        }}
      >
        <div className="form-row">
          <label>
            Player
            <select
              value={e.player_id}
              onChange={(ev) => change("player_id", ev.target.value)}
            >
              {data.players
                .filter((p) => p.team_id === e.team_id && !p.opponent)
                .map((p) => (
                  <option value={p.id} key={p.id}>
                    #{p.number} {p.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Side
            <select
              value={e.side}
              onChange={(ev) =>
                setE((x) => ({
                  ...x,
                  side: ev.target.value as Play["side"],
                  goalie_id: ev.target.value === "defense" ? x.goalie_id : null,
                }))
              }
            >
              <option>offense</option>
              <option>defense</option>
            </select>
          </label>
        </div>
        <div className="form-row">
          <label>
            Period
            <input
              type="number"
              min={1}
              max={20}
              value={e.period}
              onChange={(ev) => change("period", +ev.target.value)}
              required
            />
          </label>
          <label>
            Clock
            <input
              value={e.clock}
              onChange={(ev) => change("clock", ev.target.value)}
              required
            />
          </label>
        </div>
        {e.type === "shot" && e.side === "defense" && (
          <label>
            Goalie involved
            <select
              value={e.goalie_id ?? ""}
              onChange={(ev) => change("goalie_id", ev.target.value || null)}
            >
              <option value="">Not tagged</option>
              {data.players
                .filter(
                  (p) =>
                    p.team_id === e.team_id &&
                    p.position === "Goalie" &&
                    !p.opponent,
                )
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    #{p.number} · {p.name}
                  </option>
                ))}
            </select>
          </label>
        )}
        {needsLocation(e.type) && (
          <label>
            Field location
            <Diagram
              point={
                e.field_x !== null && e.field_y !== null
                  ? { x: e.field_x, y: e.field_y }
                  : null
              }
              onPick={(p) =>
                setE((x) => ({ ...x, field_x: p.x, field_y: p.y }))
              }
            />
          </label>
        )}
        {e.type === "shot" && (
          <>
            <div className="edit-goal">
              <Diagram
                goal
                point={{ x: e.goal_x ?? 0.5, y: e.goal_y ?? 0.5 }}
                onPick={(p) =>
                  setE((x) => ({ ...x, goal_x: p.x, goal_y: p.y }))
                }
              />
            </div>
            <div className="form-row">
              <label>
                Shot type
                <select
                  value={e.shot_type ?? "overhand"}
                  onChange={(ev) =>
                    change("shot_type", ev.target.value as Play["shot_type"])
                  }
                >
                  {shotTypes.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label>
                Result
                <select
                  value={e.result ?? "miss"}
                  onChange={(ev) =>
                    change("result", ev.target.value as Play["result"])
                  }
                >
                  {results.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
            </div>
          </>
        )}
        <label>
          Situation
          <select
            value={e.situation}
            onChange={(ev) =>
              change("situation", ev.target.value as Play["situation"])
            }
          >
            {situations.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        {e.type === "dodge" && (
          <label>
            Beat defender
            <select
              value={e.beat_defender === null ? "" : String(e.beat_defender)}
              onChange={(ev) =>
                change(
                  "beat_defender",
                  ev.target.value === "" ? null : ev.target.value === "true",
                )
              }
            >
              <option value="">Not tagged</option>
              <option value="true">Yes</option>
              <option value="false">No</option>
            </select>
          </label>
        )}
        <label>
          Notes
          <textarea
            maxLength={2000}
            value={e.notes}
            onChange={(ev) => change("notes", ev.target.value)}
          />
        </label>
        <p role="alert">{error}</p>
        <div className="form-actions">
          <button
            type="button"
            className="danger"
            onClick={() => {
              store.update((d) => ({
                ...d,
                events: d.events.filter((p) => p.id !== e.id),
              }));
              close();
            }}
          >
            <Trash2 size={16} />
            Delete event
          </button>
          <button className="primary">Save changes</button>
        </div>
      </form>
    </dialog>
  );
}
