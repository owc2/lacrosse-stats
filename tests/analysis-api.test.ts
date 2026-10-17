import { afterEach, describe, expect, it, vi } from "vitest";
import { analysisRoute, parseFactSelection } from "../server/analysis";
import { demoData } from "../src/demo";
function fixture(found = true) {
  const data = demoData();
  const bindings: unknown[][] = [];
  let current: unknown[] = [];
  const env = {
    DB: {
      prepare(sql: string) {
        return {
          bind(...v: unknown[]) {
            current = v;
            bindings.push(v);
            return this;
          },
          async first() {
            if (sql.includes("JOIN users"))
              return {
                id: "11111111-1111-4111-8111-111111111111",
                email: "owner@example.test",
              };
            if (sql.includes("workspace_owners"))
              return { user_id: "11111111-1111-4111-8111-111111111111" };
            if (sql.includes("RETURNING attempts")) return { attempts: 1 };
            return null;
          },
        };
      },
      async batch() {
        return [
          { results: data.teams },
          { results: data.players },
          { results: found ? data.games : [] },
          { results: data.events },
        ];
      },
    },
    AI: {
      run: vi.fn().mockResolvedValue({
        response: JSON.stringify({
          fact_ids: ["fact-1", "fake-fact"],
          unsupported: false,
          prose: "Invented advice: practice more; 999 goals",
        }),
      }),
    },
  } as unknown as Env;
  return { data, env, bindings };
}
const req = (gameId: string, question = "") =>
  new Request("https://avenyx.xyz/lacrosse/api/analysis", {
    method: "POST",
    headers: { Cookie: "lacrosse_session=fixture" },
    body: JSON.stringify({ gameId, question }),
  });
afterEach(() => vi.restoreAllMocks());
describe("account analysis API", () => {
  it("never returns AI-authored prose or unknown facts", async () => {
    const { data, env } = fixture();
    const r = await analysisRoute(
      req(data.games[0].id, "Summarize the recorded shots"),
      env,
    );
    const result = (await r.json()) as { selectedIds: string[]; mode: string };
    expect(result.selectedIds).toEqual(["fact-1"]);
    expect(result.mode).toBe("AI fact matching");
    expect(JSON.stringify(result)).not.toContain("999 goals");
  });
  it("refuses recommendations without calling inference", async () => {
    const { data, env } = fixture();
    const r = await analysisRoute(
      req(data.games[0].id, "What drills should we do to improve?"),
      env,
    );
    const result = (await r.json()) as { notice: string };
    expect(result.notice).toContain("cannot provide recommendations");
    expect(env.AI.run).not.toHaveBeenCalled();
  });
  it("returns 404 when a game is outside the authenticated library", async () => {
    const { data, env } = fixture(false);
    const response = await analysisRoute(req(data.games[0].id), env);
    expect(response.status).toBe(404);
    expect(env.AI.run).not.toHaveBeenCalled();
  });
  it("requires a session and rejects malformed JSON", async () => {
    const { data, env } = fixture();
    const missing = await analysisRoute(
      new Request("https://avenyx.xyz/lacrosse/api/analysis", {
        method: "POST",
        body: JSON.stringify({ gameId: data.games[0].id }),
      }),
      env,
    );
    expect(missing.status).toBe(401);
    const malformed = await analysisRoute(
      new Request("https://avenyx.xyz/lacrosse/api/analysis", {
        method: "POST",
        headers: { Cookie: "lacrosse_session=fixture" },
        body: "bad",
      }),
      env,
    );
    expect(malformed.status).toBe(400);
  });
});

describe("Workers AI response compatibility", () => {
  for (const value of [
    { fact_ids: ["fact-1"], unsupported: false },
    { response: { fact_ids: ["fact-1"], unsupported: false } },
    {
      choices: [
        {
          message: {
            content: JSON.stringify({
              fact_ids: ["fact-1"],
              unsupported: false,
            }),
          },
        },
      ],
    },
  ]) {
    it("accepts structured facts across supported envelopes", () => {
      expect(parseFactSelection(value)).toEqual({
        fact_ids: ["fact-1"],
        unsupported: false,
      });
    });
  }
  it("rejects free-form model prose", () => {
    expect(() =>
      parseFactSelection("Practice more and score 999 goals"),
    ).toThrow();
  });
});
