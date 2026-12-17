import { test, expect, vi } from "vitest";
import {
  submission,
  trend,
  shift,
  today,
  monthSchema,
  type Review,
} from "../../src/domain";
import {
  schema,
  canonical,
  evidenceForDraft,
  evidenceForTeam,
  evidenceForHistory,
  generate,
} from "../../src/server/ai";
import type { DB } from "../../src/server/db";
const call = vi.hoisted(() => vi.fn());
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent: call };
  },
}));
const row = (month: string, n: number): Review => ({
  id: "",
  managerId: "",
  employeeId: crypto.randomUUID(),
  createdAt: "",
  reviewMonth: month,
  scores: { outputQuality: n, attendance: 3, teamwork: 4 },
  comment: "Checked work",
});
test("calendar and bounds", () => {
  expect(shift("2026-01", -1)).toBe("2025-12");
  for (const m of ["2026-13", "2026-00", shift(today(), 1)])
    expect(monthSchema.safeParse(m).success).toBe(false);
});
test("gaps and observed window", () => {
  expect(trend([]).averages.teamwork).toBeNull();
  const rows = [row("2026-11", 5), row("2026-09", 4), row("2026-07", 3)];
  expect(trend(rows.slice(0, 1)).deltas.teamwork).toBeNull();
  expect(trend(rows).deltas.outputQuality).toBe(2);
  expect(trend(rows).averages.outputQuality).toBe(4);
  expect(trend([...rows, ...rows, ...rows]).observedCount).toBe(6);
  expect(
    evidenceForHistory(
      { reviews: rows, trend: trend(rows), throughMonth: "2026-11" },
      "trends",
    )["trend:outputQualityDelta"],
  ).toContain("2");
});
const r = row("2025-01", 4);
const body = {
  employeeId: r.employeeId,
  reviewMonth: r.reviewMonth,
  scores: r.scores,
  comment: " ok ",
};
test.each([0, 6, "4", 2.5, null])("reject %s", (x) => {
  expect(
    submission.safeParse({ ...body, scores: { ...body.scores, teamwork: x } })
      .success,
  ).toBe(false);
});
test("strict review", () => {
  expect(submission.parse(body).comment).toBe("ok");
  for (const obj of [
    { comment: " " },
    { comment: "x".repeat(1001) },
    { managerId: "x" },
    { employeeId: "bad" },
  ])
    expect(submission.safeParse({ ...body, ...obj }).success).toBe(false);
});
const e = evidenceForDraft(
  r.scores,
  "test@example.org 1234567890 https://example.org",
);
const valid = { draft: "Discuss goals.", evidenceIds: ["draft:notes"] };
test("AI guard", () => {
  expect(e["draft:notes"]).not.toMatch(/@|123|http/);
  const s = schema("feedback", e);
  expect(s.parse(valid)).toEqual(valid);
  for (const x of [
    { draft: "<p>" },
    { draft: "Promote them" },
    { draft: "Scored 9" },
    { extra: true },
    { evidenceIds: ["fake"] },
    { evidenceIds: ["draft:notes", "draft:notes"] },
  ])
    expect(s.safeParse({ ...valid, ...x }).success).toBe(false);
  expect(canonical({ b: 1, a: 2 })).toEqual(canonical({ a: 2, b: 1 }));
  expect(
    Object.keys(
      evidenceForTeam({
        employees: [],
        month: "",
        employeeCount: 20,
        reviewedCount: 12,
        averages: r.scores,
      }),
    ),
  ).toHaveLength(5);
});
test("failure paths, deadline and valid response", async () => {
  for (const [k, v] of Object.entries({
    GEMINI_API_KEY: "test",
    GEMINI_MODEL: "fixture",
    AI_ENABLED: "true",
    AI_CACHE_SECRET: "x".repeat(32),
  }))
    vi.stubEnv(k, v);
  const rpc = vi.fn().mockResolvedValue({ data: true });
  const run = () =>
    generate({ rpc } as unknown as DB, "id", "feedback", "2026-01", e);
  rpc.mockResolvedValueOnce({ data: false });
  await expect(run()).rejects.toMatchObject({ status: 429 });
  call.mockRejectedValueOnce(new DOMException("Timeout", "TimeoutError"));
  await expect(run()).rejects.toMatchObject({ status: 503 });
  expect(call.mock.calls[0][0].config.httpOptions.timeout).toBe(12000);
  call.mockResolvedValueOnce({ text: "invalid" });
  await expect(run()).rejects.toMatchObject({ status: 502 });
  call.mockResolvedValueOnce({ text: JSON.stringify(valid) });
  await expect(run()).resolves.toMatchObject(valid);
  vi.unstubAllEnvs();
});
