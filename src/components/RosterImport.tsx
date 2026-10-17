import { ROSTER_TEXT_LIMIT } from "../roster-source";
import { useState } from "react";
import { playerPositions } from "../model";
import { rosterPreviewSchema } from "../roster-preview";
import { store } from "../store";
import { dataSchema } from "../../server/validation";
import type { z } from "zod";
type Preview = z.infer<typeof rosterPreviewSchema>;
export function RosterImport({ onClose }: { onClose: () => void }) {
  const [url, setUrl] = useState(""),
    [text, setText] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [preview, setPreview] = useState<Preview | null>(null);
  return (
    <div className="card roster-import">
      <h2>Add a new roster</h2>
      <p>
        Paste a school roster link or player text. AI uses Llama 3.3 70B. Review
        every player before saving.
      </p>
      {!preview ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              const res = await fetch("/lacrosse/api/roster-import", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ url, text }),
              });
              const body = (await res.json()) as {
                error?: string;
                roster?: unknown;
              };
              if (!res.ok) throw Error(body.error || "Unable to read roster");
              setPreview(rosterPreviewSchema.parse(body.roster));
            } catch (e) {
              setError(e instanceof Error ? e.message : "Import failed");
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Roster website link
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://school.edu/sports/lacrosse/roster"
              disabled={busy}
            />
          </label>
          <p className="hint">
            Public HTTPS links supported. For blocked pages, paste the roster
            text below. Use one source at a time.
          </p>
          <label>
            Player text
            <textarea
              rows={8}
              maxLength={ROSTER_TEXT_LIMIT}
              value={text}
              disabled={busy}
              onChange={(e) => setText(e.target.value)}
              placeholder={"1 Carson Brown Defense\n2 Walter Zhao Faceoff"}
            />
          </label>
          <p className="hint" role="status">
            {text.length.toLocaleString()} /{" "}
            {ROSTER_TEXT_LIMIT.toLocaleString()} characters · Long rosters are
            processed in sections.
          </p>
          <button
            className="primary"
            disabled={
              busy ||
              (!url.trim() && !text.trim()) ||
              (!!url.trim() && !!text.trim())
            }
          >
            {busy ? "Reading roster…" : "Create preview with AI"}
          </button>
        </form>
      ) : (
        <div>
          <h3>Review roster · {preview.players.length} players</h3>
          <label>
            Team name
            <input
              value={preview.name}
              maxLength={120}
              onChange={(e) => setPreview({ ...preview, name: e.target.value })}
            />
          </label>
          <p className="hint">
            Check for omissions and incorrect numbers. Missing positions appear
            as Unknown.
          </p>
          <div className="roster-preview-rows">
            {preview.players.map((p, i) => (
              <div className="roster-preview-row" key={i}>
                <input
                  aria-label={`Player ${i + 1} number`}
                  value={p.number}
                  maxLength={3}
                  onChange={(e) =>
                    setPreview({
                      ...preview,
                      players: preview.players.map((p, j) =>
                        i === j ? { ...p, number: e.target.value } : p,
                      ),
                    })
                  }
                />
                <input
                  aria-label={`Player ${i + 1} name`}
                  maxLength={120}
                  value={p.name}
                  onChange={(e) =>
                    setPreview({
                      ...preview,
                      players: preview.players.map((p, j) =>
                        i === j ? { ...p, name: e.target.value } : p,
                      ),
                    })
                  }
                />
                <select
                  aria-label={`Player ${i + 1} position`}
                  value={p.position}
                  onChange={(e) =>
                    setPreview({
                      ...preview,
                      players: preview.players.map((p, j) =>
                        i === j
                          ? {
                              ...p,
                              position: e.target.value as typeof p.position,
                            }
                          : p,
                      ),
                    })
                  }
                >
                  {playerPositions.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
                <button
                  className="text-button"
                  aria-label={`Remove player ${i + 1}`}
                  onClick={() =>
                    setPreview({
                      ...preview,
                      players: preview.players.filter((_, j) => j !== i),
                    })
                  }
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
          <button
            className="secondary"
            onClick={() =>
              setPreview({
                ...preview,
                players: [
                  ...preview.players,
                  { name: "", number: "", position: "Unknown" },
                ],
              })
            }
          >
            Add player
          </button>{" "}
          <button
            className="primary"
            onClick={() => {
              try {
                const parsed = rosterPreviewSchema.parse(preview);
                if (
                  new Set(parsed.players.map((p) => p.number)).size !==
                  parsed.players.length
                )
                  throw Error("Each player needs a unique jersey number.");
                const id = crypto.randomUUID();
                store.update((d) =>
                  dataSchema.parse({
                    ...d,
                    teams: [
                      ...d.teams,
                      {
                        id,
                        name: parsed.name,
                        created_at: new Date().toISOString(),
                      },
                    ],
                    players: [
                      ...d.players,
                      ...parsed.players.map((p) => ({
                        ...p,
                        id: crypto.randomUUID(),
                        team_id: id,
                        opponent: false,
                      })),
                    ],
                  }),
                );
                onClose();
              } catch (e) {
                setError(
                  e instanceof Error ? e.message : "Check names and numbers",
                );
              }
            }}
          >
            Save roster
          </button>{" "}
          <button className="text-button" onClick={() => setPreview(null)}>
            Start over
          </button>
        </div>
      )}
      <p role="alert" className="account-error">
        {error}
      </p>
      <button className="text-button" disabled={busy} onClick={onClose}>
        Cancel
      </button>
    </div>
  );
}
