import { animatePageChange } from "./motion";
import { useAccount, openAccount } from "./account";
import { MyGames, MyTeams } from "./components/Library";
import { GameAnalysis } from "./components/GameAnalysis";
import { AccountButton, Subscriptions } from "./components/Account";
import { useEffect, useRef, useState } from "react";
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
import { parseRoute, routeHash, type View, type Route } from "./navigation";
export default function App() {
  const account = useAccount();
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  const { view } = route;
  const routeRef = useRef(route);
  const historyIndex = useRef<number>(history.state?.lacrosseIndex ?? 0);
  function transitionTo(next: Route, direction: "forward" | "back") {
    if (routeHash(routeRef.current) === routeHash(next)) return;
    routeRef.current = next;
    animatePageChange(() => setRoute(routeRef.current), direction);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  const analysisId = view === "analysis" ? route.id : "";
  const teamToOpen =
    view === "setup" || view === "practice-setup" ? route.id : "";
  const [importError, setImportError] = useState("");
  const data = useData(),
    status = useStatus();
  const game =
    (view === "games" || view === "tracker") && route.id
      ? route.id
      : (data.games.filter((g) => sessionKind(g) === "game").at(-1)?.id ?? "");
  const practice =
    view === "practice" && route.id
      ? route.id
      : (data.games.filter((g) => sessionKind(g) === "practice").at(-1)?.id ??
        "");
  useEffect(() => {
    history.replaceState(
      { ...history.state, lacrosseIndex: historyIndex.current },
      "",
      location.href,
    );
    const restore = () => {
      const next = parseRoute(location.hash);
      if (routeHash(routeRef.current) === routeHash(next)) return;
      const index = history.state?.lacrosseIndex ?? historyIndex.current + 1;
      const direction = index < historyIndex.current ? "back" : "forward";
      historyIndex.current = index;
      if (history.state?.lacrosseIndex == null)
        history.replaceState(
          { ...history.state, lacrosseIndex: index },
          "",
          location.href,
        );
      transitionTo(next, direction);
    };
    window.addEventListener("popstate", restore);
    window.addEventListener("hashchange", restore);
    return () => {
      window.removeEventListener("popstate", restore);
      window.removeEventListener("hashchange", restore);
    };
  }, []);
  const [isDemo, setIsDemo] = useState(
    sessionStorage.getItem("lacrosse-demo") === "yes",
  );
  useEffect(() => {
    if (account.user) {
      setIsDemo(false);
      sessionStorage.removeItem("lacrosse-demo");
    }
  }, [account.user?.id]);
  function go(v: View, id = "") {
    if ((v === "setup" || v === "practice-setup") && isDemo && !account.user) {
      store.update(() => ({ teams: [], players: [], games: [], events: [] }));
      setIsDemo(false);
      sessionStorage.removeItem("lacrosse-demo");
    }
    const next: Route = { view: v, id };
    const hash = routeHash(next);
    // Each distinct screen/detail gets its own entry. Repeated taps stay on one entry.
    if (location.hash !== hash) {
      historyIndex.current += 1;
      history.pushState(
        {
          lacrosseIndex: historyIndex.current,
          lacrossePrevious: routeHash(routeRef.current),
        },
        "",
        `${location.pathname}${location.search}${hash}`,
      );
    }
    const tabs: View[] = [
      "home",
      "my-games",
      "analysis",
      "games",
      "practice",
      "my-teams",
      "setup",
      "practice-setup",
      "subscriptions",
      "dashboard",
      "practice-insights",
      "dictionary",
      "new",
    ];
    transitionTo(
      next,
      tabs.indexOf(v) < tabs.indexOf(routeRef.current.view)
        ? "back"
        : "forward",
    );
  }
  function returnToGames() {
    // Reuse the existing entry so the browser's Forward button can reopen
    // the recording, rather than appending a second library entry.
    if (history.state?.lacrossePrevious === "#my-games") {
      history.back();
    } else {
      history.replaceState(
        { ...history.state, lacrossePrevious: undefined },
        "",
        `${location.pathname}${location.search}#my-games`,
      );
      transitionTo({ view: "my-games", id: "" }, "back");
    }
  }
  function analyze(id: string) {
    go("analysis", id);
  }
  function track(id: string) {
    const g = data.games.find((g) => g.id === id);
    if (g?.kind === "practice") startPractice(id);
    else start(id);
  }
  function start(id: string) {
    go("games", id);
  }
  function startPractice(id: string) {
    go("practice", id);
  }
  function demo() {
    if (data.games.some((g) => sessionKind(g) === "game")) {
      start(data.games.filter((g) => sessionKind(g) === "game").at(-1)!.id);
      return;
    }
    const d = demoData();
    store.update(() => d);
    setIsDemo(true);
    sessionStorage.setItem("lacrosse-demo", "yes");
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
              className={view === "dashboard" ? "nav-active" : ""}
              onClick={() =>
                go(
                  view.startsWith("practice")
                    ? "practice-insights"
                    : "dashboard",
                )
              }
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
          <AccountButton onNavigate={go} />
          <button
            className="nav-start"
            aria-label="New session"
            onClick={() => go("new")}
          >
            <span>New</span>
            <Plus size={22} />
          </button>
        </div>
      </header>
      <main
        data-page={view}
        className={view === "home" ? "landing" : "app-main"}
      >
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
                  <button className="primary large" onClick={() => go("new")}>
                    New <Plus size={22} />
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
            {account.user && store.hasLegacy() && (
              <section className="recording-library">
                <h2>Previous device recordings</h2>
                <p>
                  Import recordings saved by the earlier app into this account.
                </p>
                <button
                  className="secondary"
                  onClick={() => {
                    try {
                      store.importLegacy();
                    } catch (e) {
                      setImportError(
                        e instanceof Error
                          ? e.message
                          : "Unable to import recordings",
                      );
                    }
                  }}
                >
                  Import device recordings
                </button>
                <p role="alert">{importError}</p>
              </section>
            )}
            {data.games.length > 0 && (
              <section className="recording-library">
                <div className="section-title">
                  <h2>
                    {account.user
                      ? "Your recordings"
                      : "This session’s recordings"}
                  </h2>
                </div>
                <p>
                  {account.user
                    ? "Saved to your account. Select a recording to continue."
                    : "Temporary until you close this tab. Sign in to keep your recordings."}
                </p>
                <div className="session-choices">
                  {data.games.map((g) => (
                    <button
                      className="card session-choice"
                      key={g.id}
                      onClick={() =>
                        account.user
                          ? analyze(g.id)
                          : sessionKind(g) === "practice"
                            ? startPractice(g.id)
                            : start(g.id)
                      }
                    >
                      <span className="eyebrow">{sessionKind(g)}</span>
                      <h3>{g.opponent}</h3>
                      <span>
                        {g.date} <ArrowRight size={18} />
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}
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
                    sessionStorage.removeItem("lacrosse-demo");
                    go("setup");
                  }}
                >
                  Clear demo & create my team
                </button>
              </div>
            )}
            {!account.user && (
              <div className="guest-notice">
                <span>
                  Guest recordings are temporary until this tab closes.
                </span>
                <button className="text-button" onClick={() => openAccount()}>
                  Sign in to save
                </button>
              </div>
            )}
            {view === "new" && (
              <section className="new-session">
                <span className="eyebrow">START SOMETHING NEW</span>
                <h1>What are you tracking?</h1>
                <p>
                  Choose a game or a practice. Your roster is ready for either.
                </p>
                <div className="session-choices">
                  <button
                    className="card session-choice"
                    onClick={() => go("setup")}
                  >
                    <Target size={28} />
                    <h2>Game</h2>
                    <p>
                      Track a matchup, log every play, and build game
                      statistics.
                    </p>
                    <span>
                      Track a game <ArrowRight size={20} />
                    </span>
                  </button>
                  <button
                    className="card session-choice"
                    onClick={() => go("practice-setup")}
                  >
                    <BarChart3 size={28} />
                    <h2>Practice</h2>
                    <p>
                      Capture reps, shot placement, and progress in training.
                    </p>
                    <span>
                      Track practice <ArrowRight size={20} />
                    </span>
                  </button>
                </div>
              </section>
            )}
            {view === "setup" && (
              <Setup
                key={teamToOpen}
                initialTeamId={teamToOpen}
                onGame={start}
                onRosters={() => go("my-teams")}
              />
            )}{" "}
            {(view === "tracker" || view === "games") && (
              <SessionView
                onRosters={() => go("my-teams")}
                kind="game"
                id={game}
                onSelect={start}
                onInsights={() => go("dashboard")}
              />
            )}
            {view === "practice" && (
              <SessionView
                onRosters={() => go("my-teams")}
                kind="practice"
                id={practice}
                onSelect={startPractice}
                onInsights={() => go("practice-insights")}
              />
            )}
            {view === "practice-setup" && (
              <Setup
                kind="practice"
                initialTeamId={teamToOpen}
                onGame={startPractice}
                onRosters={() => go("my-teams")}
              />
            )}
            {view === "practice-insights" && <Dashboard kind="practice" />}
            {view === "dashboard" && <Dashboard />}
            {view === "dictionary" && <Dictionary />}
            {(
              ["my-games", "my-teams", "subscriptions", "analysis"] as View[]
            ).includes(view) &&
              !account.user && (
                <section className="library-empty card">
                  <h1>Sign in to your library.</h1>
                  <p>
                    Your recordings, teams, and subscription belong to your
                    account.
                  </p>
                  <button className="primary" onClick={() => openAccount()}>
                    Sign in
                  </button>
                </section>
              )}
            {account.user && view === "my-games" && (
              <MyGames onAnalyze={analyze} onTrack={track} />
            )}
            {account.user && view === "my-teams" && <MyTeams />}
            {account.user && view === "subscriptions" && <Subscriptions />}
            {account.user && view === "analysis" && (
              <GameAnalysis
                key={analysisId}
                gameId={analysisId}
                onBack={returnToGames}
                onTrack={() => track(analysisId)}
              />
            )}
          </>
        )}
      </main>
      <footer className="footer">
        <nav aria-label="Legal" className="legal-links">
          <a href="/lacrosse/privacy.html">Privacy</a>
          <a href="/lacrosse/terms.html">Terms</a>
          <a href="/lacrosse/cookies.html">Cookies &amp; storage</a>
          <a href="/lacrosse/refunds.html">Cancellations &amp; refunds</a>
          <a href="https://avenyx.xyz/#contact">Contact</a>
        </nav>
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
