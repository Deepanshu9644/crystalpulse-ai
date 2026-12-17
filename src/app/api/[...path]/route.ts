import { z } from "zod";
import { Failure, draft, monthSchema, submission, today } from "@/domain";
import { database, profile, team, history, mapReview } from "@/server/db";
import {
  generate,
  evidenceForDraft,
  evidenceForTeam,
  evidenceForHistory,
} from "@/server/ai";
const bad = () => new Failure(400, "BAD_REQUEST", "Invalid request.");
async function read(req: Request) {
  if (
    !process.env.APP_ORIGIN ||
    req.headers.get("origin") !== process.env.APP_ORIGIN
  )
    throw new Failure(
      403,
      "ORIGIN",
      "This request came from a different origin.",
    );
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
    throw bad();
  const reader = req.body?.getReader();
  if (!reader) throw bad();
  const bytes = new Uint8Array(16384);
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (size + value.length > bytes.length)
      throw new Failure(413, "TOO_LARGE", "Request too large.");
    bytes.set(value, size);
    size += value.length;
  }
  try {
    return JSON.parse(
      new TextDecoder().decode(bytes.slice(0, size)),
    ) as unknown;
  } catch {
    throw bad();
  }
}
const routes: Record<string, string> = {
  "GET auth/me": "both",
  "POST auth/login": "public",
  "POST auth/logout": "both",
  "GET manager/employees": "manager",
  "POST manager/reviews": "manager",
  "GET employee/reviews": "employee",
  "POST ai/feedback": "manager",
  "POST ai/coach": "employee",
  "POST ai/trends": "employee",
  "POST ai/team-insights": "manager",
};
async function dispatch(req: Request, path: string) {
  const role = routes[req.method + " " + path];
  if (!role) throw new Failure(404, "NOT_FOUND", "Route unavailable.");
  const params = new URL(req.url).searchParams;
  if (
    params.size &&
    (!["manager/employees", "employee/reviews"].includes(path) ||
      params.size !== 1 ||
      !params.has("month"))
  )
    throw bad();
  const body = req.method === "POST" ? await read(req) : null;
  const db = await database();
  if (path === "auth/logout") {
    z.strictObject({}).parse(body);
    const { error } = await db.auth.signOut({ scope: "local" });
    if (error)
      throw new Failure(503, "SIGNOUT", "Sign out failed. Please retry.");
    return { signedOut: true };
  }
  if (path === "auth/login") {
    const login = z
      .strictObject({
        email: z.email().max(254),
        password: z.string().min(1).max(128),
      })
      .parse(body);
    const { error } = await db.auth.signInWithPassword(login);
    if (error)
      throw error.status === 429
        ? new Failure(429, "LIMIT", "Try again later.")
        : error.status && error.status < 500
          ? new Failure(401, "LOGIN", "Check your email and password.")
          : new Failure(503, "AUTH", "Login unavailable.");
  }
  const user = await profile(db);
  if (path.startsWith("auth/")) return user;
  if (role !== user.role) throw new Failure(403, "ROLE", "Access denied.");
  const month = monthSchema.parse(params.get("month") ?? today());
  if (path === "manager/employees") return team(db, user.id, month);
  if (path === "employee/reviews") return history(db, user.id, month);
  if (path === "manager/reviews" || path === "ai/feedback") {
    const input =
      path === "ai/feedback" ? draft.parse(body) : submission.parse(body);
    const { employeeId, reviewMonth, scores } = input;
    const roster = await team(db, user.id, reviewMonth);
    const person = roster.employees.find((p) => p.id === employeeId);
    if (!person) throw new Failure(404, "NOT_FOUND", "Employee unavailable.");
    const duplicate = new Failure(
      409,
      "REVIEW_EXISTS",
      "A review already exists for this month.",
    );
    if (person.review) throw duplicate;
    if ("notes" in input)
      return generate(
        db,
        user.id,
        "feedback",
        reviewMonth,
        evidenceForDraft(scores, input.notes),
      );
    const { data, error } = await db
      .from("reviews")
      .insert({
        manager_id: user.id,
        employee_id: employeeId,
        review_month: reviewMonth + "-01",
        output_quality: scores.outputQuality,
        attendance: scores.attendance,
        teamwork: scores.teamwork,
        comment: input.comment,
      })
      .select()
      .single();
    if (error?.code === "23505") throw duplicate;
    if (error) throw error;
    return mapReview(data);
  }
  const { month: m } = z.strictObject({ month: monthSchema }).parse(body);
  if (path === "ai/team-insights")
    return generate(
      db,
      user.id,
      "team-insights",
      m,
      evidenceForTeam(await team(db, user.id, m)),
    );
  const feature = path === "ai/coach" ? "coach" : "trends";
  return generate(
    db,
    user.id,
    feature,
    m,
    evidenceForHistory(await history(db, user.id, m), feature),
  );
}
async function handler(
  req: Request,
  ctx: { params: Promise<{ path: string[] }> },
) {
  const path = (await ctx.params).path.join("/"),
    requestId = crypto.randomUUID(),
    start = Date.now();
  const respond = (status: number, payload: unknown) => {
    console.info(requestId, status, Date.now() - start);
    return Response.json(payload, {
      status,
      headers: {
        "Cache-Control": "private, no-store",
        "X-Request-Id": requestId,
      },
    });
  };
  try {
    return respond(
      path === "manager/reviews" && req.method === "POST" ? 201 : 200,
      { data: await dispatch(req, path) },
    );
  } catch (err) {
    const { status, code, message } =
      err instanceof Failure
        ? err
        : err instanceof z.ZodError
          ? new Failure(
              422,
              "VALIDATION_ERROR",
              "Check your entries and selected month.",
            )
          : new Failure(
              500,
              "SERVER",
              "Could not complete the request. Refresh to check saved data.",
            );
    return respond(status, { error: { code, message, requestId } });
  }
}
export { handler as GET, handler as POST };
