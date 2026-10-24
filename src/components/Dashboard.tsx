import { useState } from "react";
import { Download, Target, TrendingUp, Goal, Activity } from "lucide-react";
import { store, sync } from "../store";
import { useAccount, openAccount, refreshAccount } from "../account";
import { useData } from "../store";
import {
  aggregate,
  shotTypes,
  results,
  label,
  sessionKind,
  type SessionKind,
  type Play,
} from "../model";
import { Diagram } from "./Diagram";
import { downloadExport } from "../export";
export function Dashboard({
  kind = "game",
  initialId = "",
}: {
  kind?: SessionKind;
  initialId?: string;
}) {
  const allData = useData();
  const sessions = allData.games.filter((g) => sessionKind(g) === kind),
    ids = new Set(sessions.map((g) => g.id));
  const data = {
    ...allData,
    games: sessions,
    events: allData.events.filter((e) => ids.has(e.game_id)),
  };
  const practice = kind === "practice";
  const account = useAccount();
  const [downloadError, setDownloadError] = useState(""),
    [downloading, setDownloading] = useState(false);
  async function download(format: "xlsx" | "csv") {
    if (!account.user) {
      openAccount();
      return;
    }
    setDownloading(true);
    setDownloadError("");
    try {
      await sync();
      if (store.status() !== "Saved to your account")
        throw Error(
          "Connect to the internet and sync this recording before downloading.",
        );
      await downloadExport(game, format, store.workspace(), csv, kind);
      await refreshAccount();
    } catch (e) {
      const err = e as Error & { code?: string };
      setDownloadError(err.message);
      if (err.code === "AUTH_REQUIRED") openAccount();
      if (err.code === "SUBSCRIPTION_REQUIRED") openAccount(true);
    } finally {
      setDownloading(false);
    }
  }

  const [game, setGame] = useState(initialId),
    [player, setPlayer] = useState(""),
    [shotType, setShotType] = useState(""),
    [result, setResult] = useState(""),
    [side, setSide] = useState<Play["side"]>("offense"),
    [heat, setHeat] = useState(false),
    [csv, setCsv] = useState<"Players" | "Events" | "Games">("Players");
  const scoped = data.events.filter(
    (e) =>
      (!game || e.game_id === game) &&
      (!player || e.player_id === player) &&
      e.side === side &&
      (!shotType || e.shot_type === shotType) &&
      (!result || e.result === result),
  );
  const shots = scoped.filter((e) => e.type === "shot"),
    goals = shots.filter((e) => e.result === "goal").length,
    sog = shots.filter(
      (e) => e.result === "goal" || e.result === "save",
    ).length;
  const roster = data.players.filter(
    (p) =>
      !p.opponent &&
      (!game || data.games.find((g) => g.id === game)?.team_id === p.team_id) &&
      (!player || p.id === player),
  );
  const stats = aggregate(roster, scoped, !practice);
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">THE BIGGER PICTURE</span>
          <h1>
            {practice
              ? "Every rep tells a story."
              : "Every play tells a story."}
          </h1>
          <p>Review your recorded stats and download a spreadsheet.</p>
        </div>
        {
          <>
            <button
              className="primary"
              onClick={() => void download("xlsx")}
              disabled={!data.games.length || downloading}
            >
              <Download size={18} />
              {downloading ? "Preparing…" : "Download spreadsheet"}
            </button>{" "}
          </>
        }
      </div>
      {
        <>
          <section className="export-membership">
            <span>
              {account.subscribed
                ? "Pro · Unlimited downloads"
                : account.user
                  ? account.freeGame
                    ? "Free recording used · Pro for unlimited downloads"
                    : "Your first recording download is free"
                  : "Sign in to download one recording free"}
            </span>
            <button
              className="text-button"
              onClick={() => openAccount(!account.subscribed)}
            >
              {account.user
                ? account.subscribed
                  ? "Manage account"
                  : "View Pro"
                : "Sign in"}{" "}
              →
            </button>
          </section>
          <p role="alert" className="account-error">
            {downloadError}
          </p>
        </>
      }
      <section className="card filter-bar">
        <label>
          {practice ? "Practice" : "Game"}
          <select
            value={game}
            onChange={(e) => {
              setGame(e.target.value);
              setPlayer("");
            }}
          >
            <option value="">
              {practice ? "All practices" : "Full season"}
            </option>
            {data.games.map((g) => (
              <option key={g.id} value={g.id}>
                {practice ? "" : "vs. "}
                {g.opponent} · {g.date}
              </option>
            ))}
          </select>
        </label>
        <label>
          Player
          <select value={player} onChange={(e) => setPlayer(e.target.value)}>
            <option value="">All players</option>
            {data.players
              .filter(
                (p) =>
                  !p.opponent &&
                  (!game ||
                    data.games.find((g) => g.id === game)?.team_id ===
                      p.team_id),
              )
              .map((p) => (
                <option key={p.id} value={p.id}>
                  #{p.number} {p.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          Shot type
          <select
            value={shotType}
            onChange={(e) => setShotType(e.target.value)}
          >
            <option value="">All types</option>
            {shotTypes.map((t) => (
              <option key={t} value={t}>
                {label(t)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Result
          <select value={result} onChange={(e) => setResult(e.target.value)}>
            <option value="">All results</option>
            {results.map((r) => (
              <option key={r} value={r}>
                {label(r)}
              </option>
            ))}
          </select>
        </label>
      </section>
      <div className="dashboard-toolbar">
        <div className="segmented">
          <button
            className={side === "offense" ? "active" : ""}
            onClick={() => setSide("offense")}
          >
            Offense
          </button>
          <button
            className={side === "defense" ? "active" : ""}
            onClick={() => setSide("defense")}
          >
            Defense
          </button>
        </div>
        <span className="hint">{scoped.length} events in this view</span>
      </div>
      <div className="metrics">
        {[
          [
            Target,
            shots.length,
            side === "offense" ? "Total shots" : "Shots against",
          ],
          [Goal, goals, side === "offense" ? "Goals scored" : "Goals against"],
          [
            TrendingUp,
            `${shots.length ? Math.round((goals / shots.length) * 100) : 0}%`,
            "Shooting percentage",
          ],
          [Activity, sog, "Shots on goal"],
        ].map(([Icon, value, title]) => {
          const I = Icon as typeof Target;
          return (
            <section className="card metric" key={String(title)}>
              <I size={20} />
              <strong>{String(value)}</strong>
              <span>{String(title)}</span>
            </section>
          );
        })}
      </div>
      <div className="map-grid">
        <section className="card">
          <div className="section-title">
            <h2>Shot locations</h2>
            <div className="segmented small">
              <button
                className={!heat ? "active" : ""}
                onClick={() => setHeat(false)}
              >
                Shot map
              </button>
              <button
                className={heat ? "active" : ""}
                onClick={() => setHeat(true)}
              >
                Heat map
              </button>
            </div>
          </div>
          <Diagram events={shots} heat={heat} />
          <div className="map-legend">
            <span>
              <i className="green" />
              Goal
            </span>
            <span>
              <i className="blue" />
              Save
            </span>
            <span>
              <i className="orange" />
              Miss / block / post
            </span>
          </div>
        </section>
        <section className="card">
          <div className="section-title">
            <h2>Goal placement</h2>
            <span className="hint">6 × 6 ft</span>
          </div>
          <div className="goal-map">
            <Diagram goal events={shots} />
          </div>
          <p className="hint center">Viewed by the shooter</p>
        </section>
      </div>
      <section className="card stats-card">
        <div className="section-title">
          <h2>Player breakdown</h2>
          <span className="hint">
            {side === "offense"
              ? "Offensive production"
              : "Defensive involvement"}
          </span>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Player</th>
                <th>{side === "offense" ? "Shots" : "Against"}</th>
                <th>{side === "offense" ? "Goals" : "Goals against"}</th>
                {side === "offense" && (
                  <>
                    <th>Shot %</th>
                    <th>On goal</th>
                    <th>OH</th>
                    <th>SA</th>
                    <th>UH</th>
                    <th>Run</th>
                  </>
                )}
                <th>Dodges</th>
                <th>Picks</th>
                {!practice && (
                  <>
                    <th>GB</th>
                    <th>TO</th>
                    <th>CT</th>
                    <th>Assists</th>
                    <th>FO won</th>
                    <th>FO lost</th>
                    <th>Clears ✓</th>
                    <th>Clears ✕</th>
                    <th>Penalties</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {stats.map((r, i) => (
                <tr key={roster[i].id}>
                  <td>
                    <span className="table-jersey">{r.Jersey}</span>
                    <strong>{r.Player}</strong>
                    <small>{r.Position}</small>
                  </td>
                  <td>{side === "offense" ? r.Shots : r["Shots against"]}</td>
                  <td>{side === "offense" ? r.Goals : r["Goals against"]}</td>
                  {side === "offense" && (
                    <>
                      <td>{r["Shooting %"]}%</td>
                      <td>{r["Shots on goal"]}</td>
                      <td>{r.Overhand}</td>
                      <td>{r.Sidearm}</td>
                      <td>{r.Underhand}</td>
                      <td>{r["On the run"]}</td>
                    </>
                  )}
                  <td>
                    {side === "offense" ? r.Dodges : r["Dodges defended"]}
                  </td>
                  <td>{side === "offense" ? r.Picks : r["Picks defended"]}</td>
                  {!practice && (
                    <>
                      <td>{r["Ground balls"]}</td>
                      <td>{r.Turnovers}</td>
                      <td>{r["Caused turnovers"]}</td>
                      <td>{r.Assists}</td>
                      <td>{r["Faceoffs won"]}</td>
                      <td>{r["Faceoffs lost"]}</td>
                      <td>{r["Clears successful"]}</td>
                      <td>{r["Clears failed"]}</td>
                      <td>{r.Penalties}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {!stats.length && (
            <div className="empty-state">
              <h3>No players yet.</h3>
              <p>Create a roster to see player stats.</p>
            </div>
          )}
        </div>
        <p className="hint">
          GB ground balls · TO turnovers · CT caused turnovers · FO faceoffs. OH
          overhand · SA sidearm · UH underhand · Run on the run. Shots on goal =
          goals + saves.
        </p>
      </section>
      {
        <>
          <section className="card export-card">
            <div>
              <h2>Your data. Ready to go.</h2>
              <p>
                Spreadsheet includes Players, Events, and Games sheets. Practice
                recordings are labeled as practice.
              </p>
              <span className="hint">
                Download scope:{" "}
                {game
                  ? practice
                    ? "selected practice"
                    : "selected game"
                  : practice
                    ? "all practices"
                    : "full season"}
                . Player, map, and side filters affect this dashboard only.
              </span>
            </div>
            <div className="export-actions">
              <button
                className="primary"
                onClick={() => void download("xlsx")}
                disabled={!data.games.length || downloading}
              >
                <Download size={17} />
                {downloading ? "Preparing…" : "Download Excel (.xlsx)"}
              </button>
              <label className="sr-only" htmlFor="csv-kind">
                CSV sheet
              </label>
              <select
                id="csv-kind"
                value={csv}
                onChange={(e) => setCsv(e.target.value as typeof csv)}
              >
                <option>Players</option>
                <option>Events</option>
                <option>Games</option>
              </select>
              <button
                className="secondary"
                onClick={() => void download("csv")}
                disabled={!data.games.length || downloading}
              >
                Download CSV
              </button>
            </div>
          </section>{" "}
        </>
      }
    </>
  );
}
