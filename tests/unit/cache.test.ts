import { test, vi, expect } from "vitest";
import { generate } from "../../src/server/ai";
import type { DB } from "../../src/server/db";
const request = vi.hoisted(() => vi.fn());
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent: request };
  },
}));
test("signed cache ignores tampering, expires and respects feature keys", async () => {
  for (const [k, v] of Object.entries({
    AI_ENABLED: "true",
    AI_CACHE_SECRET: "Z".repeat(32),
    GEMINI_API_KEY: "testing",
    GEMINI_MODEL: "test",
  }))
    vi.stubEnv(k, v);
  const insight = {
    text: "Review collaboration habits.",
    evidenceIds: ["team:reviewedCount"],
  };
  request.mockResolvedValue({
    text: JSON.stringify({ summary: insight, discussionTopics: [] }),
  });
  let cached: Record<string, unknown> | null = null;
  const query = {
    select: () => query,
    match: () => query,
    gt: () => query,
    maybeSingle: () => ({ data: cached }),
    upsert: (v: Record<string, unknown>) => {
      cached = v;
    },
  };
  const rpc = vi.fn(() => ({ data: true }));
  const db = { from: () => query, rpc } as unknown as DB;
  const run = (owner = "m", e = "one") =>
    generate(db, owner, "team-insights", "2026-01", {
      "team:reviewedCount": e,
    });
  expect((await run()).meta.cached).toBe(false);
  expect((await run()).meta.cached).toBe(true);
  expect(rpc).toHaveBeenCalledTimes(1);
  Object.assign(cached!, { signature: "bad" });
  expect((await run()).meta.cached).toBe(false);
  expect((await run("other")).meta.cached).toBe(false);
  expect((await run("other", "two")).meta.cached).toBe(false);
  vi.useFakeTimers();
  vi.advanceTimersByTime(86401000);
  expect((await run("other", "two")).meta.cached).toBe(false);
  vi.useRealTimers();
  vi.unstubAllEnvs();
});
