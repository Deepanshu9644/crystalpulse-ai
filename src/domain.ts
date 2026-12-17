import { z } from "zod";
export const dimensions = {
  outputQuality: "Output quality",
  attendance: "Attendance",
  teamwork: "Teamwork",
};
export type Metric = keyof typeof dimensions;
export const keys = Object.keys(dimensions) as Metric[];
export const today = () =>
  new Date(Date.now() + 19800000).toISOString().slice(0, 7);
export function shift(month: string, n: number) {
  const d = new Date(month + "-01T00:00Z");
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
}
export const monthSchema = z
  .string()
  .regex(/^[1-9]\d{3}-(0[1-9]|1[0-2])$/)
  .refine((m) => m <= today());
const rating = z.int().min(1).max(5),
  note = z.string().trim().min(1).max(1000);
export const base = z.strictObject({
  employeeId: z.uuid(),
  reviewMonth: monthSchema,
  scores: z.strictObject({
    outputQuality: rating,
    attendance: rating,
    teamwork: rating,
  }),
});
export const submission = base.extend({ comment: note });
export const draft = base.extend({
  notes: note,
  syntheticDataConfirmed: z.literal(true),
});
export type Review = z.infer<typeof submission> & {
  id: string;
  managerId: string;
  createdAt: string;
};
export type Profile = {
  id: string;
  role: "manager" | "employee";
  displayName: string;
};
export type Person = Pick<Profile, "id" | "displayName"> & {
  review: Review | null;
  status: "pending" | "reviewed";
};
export function metrics(fn: (key: Metric) => number | null) {
  return Object.fromEntries(keys.map((k) => [k, fn(k)])) as Record<
    Metric,
    number | null
  >;
}
export function means(rows: Review[]) {
  return metrics((k) =>
    rows.length
      ? Math.round(
          (rows.reduce((a, r) => a + r.scores[k], 0) * 10) / rows.length,
        ) / 10
      : null,
  );
}
export function trend(rows: Review[]) {
  const sample = rows.slice(0, 6),
    first = sample.at(-1),
    last = sample[0];
  return {
    observedCount: sample.length,
    firstMonth: first?.reviewMonth ?? null,
    latestMonth: last?.reviewMonth ?? null,
    averages: means(sample),
    deltas: metrics((k) =>
      first && sample.length > 1 ? last.scores[k] - first.scores[k] : null,
    ),
  };
}
export type Team = {
  month: string;
  employees: Person[];
  employeeCount: number;
  reviewedCount: number;
  averages: ReturnType<typeof means>;
};
export type History = {
  throughMonth: string;
  reviews: Review[];
  trend: ReturnType<typeof trend>;
};
export class Failure extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
