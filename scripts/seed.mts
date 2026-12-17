import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
const env = z
  .object({
    NEXT_PUBLIC_SUPABASE_URL: z.url(),
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
    DEMO_MANAGER_PASSWORD: z.string().min(14),
    DEMO_EMPLOYEE_PASSWORD: z.string().min(14),
  })
  .parse(process.env);
const client = createClient(
  env.NEXT_PUBLIC_SUPABASE_URL,
  env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
async function seed() {
  const { data, error } = await client.auth.admin.listUsers({ perPage: 1000 });
  if (error || data.users.length >= 1000) throw Error();
  let manager_id = "";
  const now = new Date(Date.now() + 19800000);
  for (let i = 0; i <= 20; i++) {
    const n = String(i).padStart(2, "0"),
      email = (i ? "employee" + n : "manager") + "@crystalpulse.example";
    let id = data.users.find((u) => u.email === email)?.id;
    if (!id) {
      const result = await client.auth.admin.createUser({
        email,
        password: i ? env.DEMO_EMPLOYEE_PASSWORD : env.DEMO_MANAGER_PASSWORD,
        email_confirm: true,
      });
      if (result.error) throw Error("Auth creation failed");
      id = result.data.user.id;
    }
    if (!i) manager_id = id;
    const profile = {
      id,
      display_name: i ? "Employee " + n : "Demo Manager",
      role: i ? "employee" : "manager",
      manager_id: i ? manager_id : null,
    };
    const existing = await client
      .from("profiles")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (
      existing.error ||
      (existing.data &&
        (existing.data.role !== profile.role ||
          existing.data.manager_id !== profile.manager_id))
    )
      throw Error();
    if (!existing.data && (await client.from("profiles").insert(profile)).error)
      throw Error();
    if (!i || i === 20) continue;
    for (const offset of i === 19 ? [1] : i <= 12 ? [3, 2, 1, 0] : [3, 2, 1]) {
      const review_month = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1),
      )
        .toISOString()
        .slice(0, 10);
      const { error } = await client
        .from("reviews")
        .insert({
          employee_id: id,
          manager_id,
          review_month,
          output_quality: 3 + ((i + offset) % 3),
          attendance: 3 + ((i * 2 + offset) % 3),
          teamwork: 5 - ((i + offset) % 2),
          comment: [
            "Shared progress during handoffs. Try including a short checklist with the next release.",
            "Supported teammates during planning. Flag scheduling conflicts earlier in the week.",
            "Completed assigned work. Walk through one quality check at the next team meeting.",
            "Documented open questions. Agree on priorities before starting the next cycle.",
          ][offset],
        });
      if (error && error.code !== "23505") throw Error();
    }
  }
  console.log("Seed verified for one manager and 20 employees.");
}
seed().catch(() => {
  console.error(
    "Seed failed. Check isolated project, migration and admin configuration.",
  );
  process.exitCode = 1;
});
