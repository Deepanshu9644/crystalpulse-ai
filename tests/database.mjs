import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
process.loadEnvFile(".env.seed");
process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
assert.equal(url, "http://127.0.0.1:54321");
async function session(user) {
  const db = createClient(
    url,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data, error } = await db.auth.signInWithPassword({
    email: user + "@crystalpulse.example",
    password:
      user === "manager"
        ? process.env.DEMO_MANAGER_PASSWORD
        : process.env.DEMO_EMPLOYEE_PASSWORD,
  });
  assert.equal(error, null);
  return { db, id: data.user.id };
}
const m = await session("manager"),
  a = await session("employee01"),
  b = await session("employee02");
assert.equal(
  (await m.db.from("profiles").select().throwOnError()).data.length,
  21,
);
assert.equal(
  (await a.db.from("profiles").select().throwOnError()).data.length,
  1,
);
assert.equal(
  (await a.db.from("reviews").select().eq("employee_id", b.id).throwOnError())
    .data.length,
  0,
);
assert.ok(
  (await a.db.from("profiles").update({ role: "manager" }).eq("id", a.id))
    .error,
);
const row = {
  employee_id: b.id,
  manager_id: m.id,
  review_month: "1999-02-01",
  output_quality: 4,
  attendance: 3,
  teamwork: 5,
  comment: "Synthetic collaboration test",
};
assert.ok((await a.db.from("reviews").insert(row)).error);
for (const extra of [
  { output_quality: 0 },
  { attendance: 6 },
  { comment: " \t " },
  { review_month: "2999-01-01" },
  { created_at: new Date().toISOString() },
  { manager_id: a.id },
]) {
  const { error } = await m.db.from("reviews").insert({ ...row, ...extra });
  assert.ok(error && error.code !== "23505");
}
const existing = (
  await m.db
    .from("reviews")
    .select("review_month")
    .eq("employee_id", b.id)
    .throwOnError()
).data;
for (
  let year = 1999;
  existing.some((r) => r.review_month === row.review_month);
  year--
)
  row.review_month = year + "-03-01";
const pair = await Promise.all(
  [1, 2].map(() => m.db.from("reviews").insert(row).select()),
);
assert.deepEqual(pair.map((r) => r.status).sort(), [201, 409]);
assert.equal(
  (
    await b.db
      .from("reviews")
      .select()
      .eq("review_month", row.review_month)
      .single()
      .throwOnError()
  ).data.comment,
  row.comment,
);
assert.ok(
  (await b.db.from("reviews").delete().eq("review_month", row.review_month))
    .error,
);
const quotaUser = await session("employee18");
const results = await Promise.all(
  Array.from({ length: 6 }, () =>
    quotaUser.db.rpc("consume_ai_quota").throwOnError(),
  ),
);
assert.ok(results.filter((r) => r.data).length <= 5);
assert.ok((await quotaUser.db.from("ai_quota").select()).error);
console.log(
  "Passed profile isolation, review grants, constraints, concurrent uniqueness, employee readback and quota ceiling.",
);
