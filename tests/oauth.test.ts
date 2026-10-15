import { afterEach, describe, expect, it, vi } from "vitest";
import { authRoute } from "../server/auth";
const env = {
  GOOGLE_CLIENT_ID: " test-client ",
  GOOGLE_CLIENT_SECRET: " test-secret ",
  DB: {
    prepare: () => ({
      bind: () => ({
        first: async () => ({ nonce: "nonce", verifier: "verifier" }),
      }),
    }),
  },
} as unknown as Env;
afterEach(() => vi.restoreAllMocks());
describe("OAuth callback failure handling", () => {
  it("classifies rejected credentials without exposing provider descriptions or secrets", async () => {
    const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json(
        {
          error: "invalid_client",
          error_description: "sensitive test-secret request detail",
        },
        { status: 401 },
      ),
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await authRoute(
      new Request(
        "https://avenyx.xyz/lacrosse/api/auth/google/callback?state=state&code=one-time-code",
        { headers: { Cookie: "lacrosse_oauth=state" } },
      ),
      env,
    );
    const result = (await response.json()) as { code: string; error: string };
    expect(result.code).toBe("invalid_client");
    expect(result.error).toContain("rejected the app credentials");
    expect(JSON.stringify(result)).not.toContain("test-secret");
    const sent = fetcher.mock.calls[0][1]?.body as URLSearchParams;
    expect(sent.get("client_secret")).toBe("test-secret");
    expect(sent.get("client_id")).toBe("test-client");
    expect(sent.get("redirect_uri")).toBe(
      "https://avenyx.xyz/lacrosse/api/auth/google/callback",
    );
    expect(sent.get("code_verifier")).toBe("verifier");
  });
  it("rejects a browser state mismatch before exchanging any authorization code", async () => {
    const fetcher = vi.spyOn(globalThis, "fetch");
    const response = await authRoute(
      new Request(
        "https://avenyx.xyz/lacrosse/api/auth/google/callback?state=state&code=code",
        { headers: { Cookie: "lacrosse_oauth=different" } },
      ),
      env,
    );
    expect(response.status).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
