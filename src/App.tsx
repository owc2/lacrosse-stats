import { AccountButton } from "./components/Account";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Target,
  BarChart3,
  Download,
  Check,
  Plus,
  BookOpen,
  ChevronRight,
} from "lucide-react";
import { useData, useStatus, store } from "./store";
import { demoData } from "./demo";
import { Diagram } from "./components/Diagram";
import { Backup } from "./components/Backup";
import { Setup } from "./components/Setup";
import { SessionView } from "./components/SessionView";
import { sessionKind } from "./model";
import { Dashboard } from "./components/Dashboard";
import { Dictionary } from "./components/Dictionary";
type View =
  | "home"
  | "setup"
  | "tracker"
  | "games"
  | "practice"
  | "practice-setup"
  | "practice-insights"
  | "dashboard"
  | "dictionary";
export default function App() {
  const data = useData(),
    status = useStatus();
  const [view, setView] = useState<View>(
    () =>
      ([
        "setup",
        "tracker",
        "games",
        "practice",
        "practice-setup",
        "practice-insights",
        "dashboard",
        "dictionary",
      ].includes(location.hash.slice(1))
        ? location.hash.slice(1)
        : "home") as View,
  );
  const [game, setGame] = useState(
    data.games.filter((g) => sessionKind(g) === "game").at(-1)?.id ?? "",
  );
  const [practice, setPractice] = useState(
    data.games.filter((g) => sessionKind(g) === "practice").at(-1)?.id ?? "",
  );
  const practiceView = view.startsWith("practice");
  const [isDemo, setIsDemo] = useState(
    localStorage.getItem("lacrosse-demo") === "yes",
  );
  function go(v: View) {
    if (v === "setup" && isDemo) {
      store.update(() => ({ teams: [], players: [], games: [], events: [] }));
      setIsDemo(false);
      localStorage.removeItem("lacrosse-demo");
      setGame("");
    }
    setView(v);
    history.replaceState(
      null,
      "",
      `${location.pathname}#${v === "home" ? "" : v}`,
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function start(id: string) {
    setGame(id);
    go("games");
  }
  function startPractice(id: string) {
    setPractice(id);
    go("practice");
  }
  function demo() {
    if (data.games.some((g) => sessionKind(g) === "game")) {
      start(data.games.filter((g) => sessionKind(g) === "game").at(-1)!.id);
      return;
    }
    const d = demoData();
    store.update(() => d);
    setIsDemo(true);
    localStorage.setItem("lacrosse-demo", "yes");
    start(d.games[0].id);
  }
  if (store.issue())
    return (
      <main className="app-main">
        <h1>Let’s recover your data.</h1>
        <p>{store.issue()}</p>
        <button
          className="secondary"
          onClick={() => {
            const u = URL.createObjectURL(
              new Blob([store.recovery()], { type: "application/json" }),
            );
            const a = document.createElement("a");
            a.href = u;
            a.download = "lacrosse-recovery.json";
            a.click();
            setTimeout(() => URL.revokeObjectURL(u), 1000);
          }}
        >
          Save recovery file
        </button>
        <Backup />
      </main>
    );
  return (
    <>
      <header className="nav">
        <div className="nav-inner">
          <button
            className="brand"
            onClick={() => go("home")}
            aria-label="Lacrosse Stats home"
          >
            <span className="brand-icon">
              <Target size={22} />
            </span>
            <strong>
              lacrosse<span className="brand-light"> / stats</span>
            </strong>
          </button>
          <nav aria-label="Main navigation">
            <button
              className={
                view === "tracker" || view === "games" || view === "setup"
                  ? "nav-active"
                  : ""
              }
              onClick={() => (game ? go("games") : go("setup"))}
            >
              Games
            </button>
            <button
              className={practiceView ? "nav-active" : ""}
              onClick={() => go("practice")}
            >
              Practice
            </button>
            <button
              className={view === "dashboard" ? "nav-active" : ""}
              onClick={() => go("dashboard")}
            >
              Insights
            </button>
            <button
              className={`dictionary-nav ${view === "dictionary" ? "nav-active" : ""}`}
              onClick={() => go("dictionary")}
            >
              Playbook
            </button>
          </nav>
          <AccountButton />
          <button
            className="nav-start"
            aria-label={practiceView ? "New practice" : "New game"}
            onClick={() => go(practiceView ? "practice-setup" : "setup")}
          >
            <Plus size={17} />
            <span>{practiceView ? "New practice" : "New game"}</span>
          </button>
        </div>
      </header>
      <main className={view === "home" ? "landing" : "app-main"}>
        {view === "home" ? (
          <>
            <section className="hero">
              <div className="hero-copy">
                <span className="hero-badge">
                  <span className="live-dot" /> BUILT FOR THE SIDELINE. AND THE
                  SCREEN.
                </span>
                <h1>
                  Lacrosse Stats.
                  <br />
                  <span>Effortless.</span>
                </h1>
                <p>
                  Less time logging.
                  <br />
                  More time understanding the game.
                </p>
                <div className="hero-actions">
                  <button className="primary large" onClick={() => go("setup")}>
                    Start a game
                    <ArrowRight size={19} />
                  </button>
                  <button className="text-button" onClick={demo}>
                    {data.games.some((g) => sessionKind(g) === "game")
                      ? "Resume your game"
                      : "Explore a demo"}
                    <ArrowUpRight size={17} />
                  </button>
                </div>
                <div className="hero-assurances">
                  <span>
                    <Check size={14} />
                    Free to track
                  </span>
                  <span>
                    <Check size={14} />
                    Works offline
                  </span>
                </div>
              </div>
              <div className="hero-visual">
                <div className="visual-caption">
                  <span className="live-dot" /> THE GAME, IN FOCUS{" "}
                  <span>01 / FIELD VIEW</span>
                </div>
                <div className="hero-field">
                  <Diagram
                    compact
                    events={[
                      {
                        id: "a",
                        field_x: 0.78,
                        field_y: 0.44,
                        result: "goal",
                      },
                      {
                        id: "b",
                        field_x: 0.71,
                        field_y: 0.3,
                        result: "save",
                      },
                      {
                        id: "c",
                        field_x: 0.81,
                        field_y: 0.66,
                        result: "goal",
                      },
                      {
                        id: "d",
                        field_x: 0.64,
                        field_y: 0.51,
                        result: "miss",
                      },
                    ]}
                  />
                  <div className="shot-annotation">
                    <span className="annotation-dot" />
                    SHOT LOGGED<small>Overhand · Goal</small>
                  </div>
                </div>
                <div className="floating-stat">
                  <span className="stat-icon">
                    <TrendingIcon />
                  </span>
                  <div>
                    <small>EVERY DETAIL COUNTS</small>
                    <strong>From play to insight.</strong>
                  </div>
                  <Check size={18} />
                </div>
                <div className="visual-bottom">
                  <span>FIELD POSITION</span>
                  <span>SHOT PLACEMENT</span>
                  <span>PLAYER IMPACT</span>
                </div>
              </div>
            </section>
            <section className="feature-strip">
              {[
                [
                  Target,
                  "Capture the moment.",
                  "Tap the field. Tag the play. Keep watching.",
                ],
                [
                  BarChart3,
                  "See the whole game.",
                  "Player stats, shot maps, and patterns that matter.",
                ],
                [
                  Download,
                  "Take it with you.",
                  "One game free. Unlimited downloads with Pro.",
                ],
              ].map(([Icon, title, desc]) => {
                const I = Icon as typeof Target;
                return (
                  <div key={String(title)}>
                    <I size={22} />
                    <h2>{String(title)}</h2>
                    <p>{String(desc)}</p>
                  </div>
                );
              })}
            </section>
            <section className="landing-bottom">
              <span>Designed for coaches. Built for the game.</span>
              <button className="text-button" onClick={() => go("dictionary")}>
                Our tagging playbook
                <ChevronRight size={16} />
              </button>
            </section>
          </>
        ) : (
          <>
            {isDemo && (
              <div className="demo-banner">
                You’re exploring demo data.
                <button
                  onClick={() => {
                    store.update(() => ({
                      teams: [],
                      players: [],
                      games: [],
                      events: [],
                    }));
                    setIsDemo(false);
                    localStorage.removeItem("lacrosse-demo");
                    setGame("");
                    go("setup");
                  }}
                >
                  Clear demo & create my team
                </button>
              </div>
            )}
            {view === "setup" && <Setup onGame={start} />}{" "}
            {(view === "tracker" || view === "games") && (
              <SessionView
                kind="game"
                id={game}
                onSelect={start}
                onInsights={() => go("dashboard")}
              />
            )}
            {view === "practice" && (
              <SessionView
                kind="practice"
                id={practice}
                onSelect={startPractice}
                onInsights={() => go("practice-insights")}
              />
            )}
            {view === "practice-setup" && (
              <Setup kind="practice" onGame={startPractice} />
            )}
            {view === "practice-insights" && <Dashboard kind="practice" />}
            {view === "dashboard" && <Dashboard />}
            {view === "dictionary" && <Dictionary />}
          </>
        )}
      </main>
      <footer className="footer">
        <span>
          AVENYX <span className="dot">/</span> LACROSSE STATS
        </span>
        <span className="save-status">
          <span className="live-dot" />
          {status}
        </span>
        <button
          className="text-button mobile-playbook"
          onClick={() => go("dictionary")}
        >
          <BookOpen size={15} />
          Playbook
        </button>
      </footer>
    </>
  );
}
function TrendingIcon() {
  return <BarChart3 size={21} />;
}
