import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Send, Sparkles } from "lucide-react";
import { useData, store, sync } from "../store";
import { type Analysis, type Fact } from "../analysis";
interface Reply {
  analysis: Analysis;
  selectedIds: string[];
  mode: string;
  notice?: string;
}
interface Message {
  role: "user" | "assistant";
  text?: string;
  facts?: Fact[];
  mode?: string;
}
export function GameAnalysis({
  gameId,
  onBack,
  onTrack,
}: {
  gameId: string;
  onBack: () => void;
  onTrack: () => void;
}) {
  const data = useData(),
    game = data.games.find((g) => g.id === gameId),
    tail = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<Message[]>([]),
    [analysis, setAnalysis] = useState<Analysis | null>(null),
    [question, setQuestion] = useState(""),
    [busy, setBusy] = useState(true),
    [error, setError] = useState("");
  async function request(
    question: string,
    history: Message[],
    signal?: AbortSignal,
  ) {
    await sync();
    if (store.status() !== "Saved to your account")
      throw Error(
        "Connect and save this recording before opening its account analysis.",
      );
    const r = await fetch("/lacrosse/api/analysis", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        gameId,
        question,
        history: history
          .slice(-6)
          .map((m) => ({
            role: m.role,
            content: m.text?.slice(0, 1200) ?? "Recorded fact response",
          })),
      }),
      signal,
    });
    const result = (await r.json()) as Reply & { error?: string };
    if (!r.ok) throw Error(result.error ?? "Analysis is unavailable");
    return result;
  }
  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setError("");
    setMessages([]);
    setAnalysis(null);
    void request("", [], controller.signal)
      .then((reply) => {
        if (controller.signal.aborted) return;
        setAnalysis(reply.analysis);
        setMessages([
          {
            role: "assistant",
            mode: "Recorded-data summary",
            text: "Here is the evidence available in this recording. Higher/lower result rates are shown where comparable recorded samples exist; they are not general skill ratings.",
            facts: reply.selectedIds.flatMap((id) =>
              reply.analysis.facts.filter((f) => f.id === id),
            ),
          },
        ]);
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setError(e instanceof Error ? e.message : "Unable to load analysis");
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [gameId]);
  async function send(value = question) {
    const q = value.trim();
    if (!q || busy) return;
    const next = [...messages, { role: "user" as const, text: q }];
    setMessages(next);
    setQuestion("");
    setBusy(true);
    setError("");
    try {
      const reply = await request(q, next);
      setAnalysis(reply.analysis);
      setMessages([
        ...next,
        {
          role: "assistant",
          text: reply.notice,
          mode: reply.mode,
          facts: reply.selectedIds.flatMap((id) =>
            reply.analysis.facts.filter((f) => f.id === id),
          ),
        },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to answer");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (messages.length > 1)
      tail.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages]);
  if (!game)
    return (
      <section>
        <h1>Recording not found</h1>
        <button className="secondary" onClick={onBack}>
          My games
        </button>
      </section>
    );
  return (
    <section className="analysis-page">
      <button className="text-button" onClick={onBack}>
        <ArrowLeft size={16} />
        My games
      </button>
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            {game.kind === "practice" ? "PRACTICE" : "GAME"} · {game.date}
          </span>
          <h1>{game.opponent}</h1>
          <p>
            {data.teams.find((t) => t.id === game.team_id)?.name}
            {game.location && ` · ${game.location}`}
          </p>
        </div>
        <button className="secondary" onClick={onTrack}>
          Open tracker
        </button>
      </div>
      <div className="card analysis-chat">
        <div className="chat-heading">
          <Sparkles size={21} />
          <div>
            <h2>Recording analyst</h2>
            <p>Objective results · No recommendations</p>
          </div>
          <span className="badge">Evidence only</span>
        </div>
        <div
          className="chat-messages"
          role="log"
          aria-label="Game analysis conversation"
          aria-live="polite"
        >
          {messages.map((m, i) => (
            <article className={`chat-message ${m.role}`} key={i}>
              <span className="eyebrow">
                {m.role === "user" ? "YOU" : m.mode}
              </span>
              {m.text && <p>{m.text}</p>}
              {m.facts?.map((f) => (
                <div className="analysis-fact" key={f.id}>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                  <details>
                    <summary>
                      {f.eventCount} source event{f.eventCount === 1 ? "" : "s"}{" "}
                      · {f.id}
                    </summary>
                    <ul>
                      {f.eventIds.map((id) => {
                        const e = data.events.find((e) => e.id === id),
                          p = data.players.find((p) => p.id === e?.player_id);
                        return (
                          <li key={id}>
                            {e
                              ? `${game.kind === "practice" ? "Set" : "Period"} ${e.period} · ${e.clock} · #${p?.number} ${p?.name} · ${e.side} ${e.type}${e.result ? ` · ${e.result}` : ""}`
                              : "Event unavailable"}
                          </li>
                        );
                      })}
                    </ul>
                    {f.eventCount > f.eventIds.length && (
                      <p>
                        Showing the first {f.eventIds.length} source events. All{" "}
                        {f.eventCount} are included in the calculation.
                      </p>
                    )}
                  </details>
                </div>
              ))}
            </article>
          ))}
          {busy && (
            <p role="status">
              {messages.length
                ? "Matching your question to recorded facts…"
                : "Reading recorded events…"}
            </p>
          )}
          <div ref={tail} />
        </div>
        {analysis && (
          <details className="analysis-limitations">
            <summary>Data coverage & limitations</summary>
            <ul>
              {analysis.limitations.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </details>
        )}
        <p className="account-error" role="alert">
          {error}
        </p>
        <div className="chat-prompts">
          {[
            "Player strengths and weaknesses",
            "Goalie results and coverage",
            "Compare shot types",
          ].map((q) => (
            <button
              className="secondary"
              key={q}
              disabled={busy}
              onClick={() => void send(q)}
            >
              {q}
            </button>
          ))}
        </div>
        <form
          className="chat-composer"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <label className="sr-only" htmlFor="analysis-question">
            Ask about this recording
          </label>
          <input
            id="analysis-question"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={1000}
            placeholder="Ask about a player, goalie, shot type, or period…"
            disabled={busy && !analysis}
          />
          <button
            className="primary"
            disabled={busy || !question.trim()}
            aria-label="Send question"
          >
            <Send size={18} />
          </button>
        </form>
      </div>
    </section>
  );
}
