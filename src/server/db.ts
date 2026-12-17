import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import {
  Failure,
  means,
  shift,
  trend,
  type Review,
  type Profile,
  type Team,
} from "@/domain";
export async function database() {
  const jar = await cookies();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key)
    throw new Failure(503, "CONFIG", "Supabase is not configured.");
  return createServerClient(url, key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (items) => {
        for (const { name, value, options } of items)
          jar.set(name, value, {
            ...options,
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.APP_ORIGIN?.startsWith("https:"),
          });
      },
    },
  });
}
export type DB = Awaited<ReturnType<typeof database>>;
export async function profile(db: DB): Promise<Profile> {
  const {
    data: { user },
    error,
  } = await db.auth.getUser();
  if (!user || error)
    throw new Failure(401, "UNAUTHORIZED", "Please sign in again.");
  const p = await db
    .from("profiles")
    .select("id,display_name,role")
    .eq("id", user.id)
    .maybeSingle()
    .throwOnError();
  if (!p.data) {
    await db.auth.signOut({ scope: "local" });
    throw new Failure(403, "FORBIDDEN", "Missing demo profile.");
  }
  return { id: user.id, displayName: p.data.display_name, role: p.data.role };
}
export function mapReview(r: {
  id: string;
  employee_id: string;
  manager_id: string;
  created_at: string;
  review_month: string;
  comment: string;
  attendance: number;
  teamwork: number;
  output_quality: number;
}): Review {
  return {
    id: r.id,
    employeeId: r.employee_id,
    managerId: r.manager_id,
    createdAt: r.created_at,
    reviewMonth: r.review_month.slice(0, 7),
    comment: r.comment,
    scores: {
      attendance: r.attendance,
      teamwork: r.teamwork,
      outputQuality: r.output_quality,
    },
  };
}
export async function team(db: DB, id: string, month: string): Promise<Team> {
  const { data: people } = await db
    .from("profiles")
    .select("id,display_name")
    .eq("manager_id", id)
    .eq("role", "employee")
    .order("display_name")
    .throwOnError();
  const rows = people.length
    ? (
        await db
          .from("reviews")
          .select("*")
          .in(
            "employee_id",
            people.map((p) => p.id),
          )
          .eq("review_month", month + "-01")
          .throwOnError()
      ).data.map(mapReview)
    : [];
  return {
    month,
    employeeCount: people.length,
    reviewedCount: rows.length,
    averages: means(rows),
    employees: people.map((p) => {
      const review = rows.find((r) => r.employeeId === p.id) ?? null;
      return {
        id: p.id,
        displayName: p.display_name,
        review,
        status: review ? "reviewed" : "pending",
      };
    }),
  };
}
export async function history(db: DB, id: string, month: string) {
  const reviews = (
    await db
      .from("reviews")
      .select("*")
      .eq("employee_id", id)
      .gte("review_month", shift(month, -11) + "-01")
      .lte("review_month", month + "-01")
      .order("review_month", { ascending: false })
      .throwOnError()
  ).data.map(mapReview);
  return { throughMonth: month, reviews, trend: trend(reviews) };
}
