import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, ChartNoAxesCombined, Clock, Users } from "lucide-react";
import { dimensions, keys, type Team } from "@/domain";
import Insights from "./Insights";
export function Scores({ scores }: { scores: Team["averages"] }) {
  return keys.map((k, i) => {
    const Icon = [ChartNoAxesCombined, Clock, Users][i];
    return (
      <section key={k}>
        <p>
          <Icon />
          {dimensions[k]}
        </p>
        <strong>{scores[k]?.toFixed(1) ?? "—"}</strong> / 5
      </section>
    );
  });
}
export default function Manager({ data: t }: { data: Team }) {
  const [q, search] = useState(""),
    [filter, select] = useState("");
  const visible = t.employees.filter(
    (e) =>
      e.displayName.toLowerCase().includes(q.toLowerCase().trim()) &&
      (!filter || filter === e.status),
  );
  const pct = t.employeeCount
    ? Math.round((100 * t.reviewedCount) / t.employeeCount)
    : 0;
  return (
    <>
      {useSearchParams().has("saved") && (
        <div role="status" className="toast">
          Review saved successfully
        </div>
      )}
      <div className="cards">
        <section className="progressCard">
          Reviewed
          <div>
            <strong>{t.reviewedCount}</strong> / {t.employeeCount} · {pct}%
          </div>
          <progress max="100" value={pct} aria-label="Completion" />
        </section>
        <Scores scores={t.averages} />
      </div>
      <p>
        {t.reviewedCount
          ? "Team averages include completed reviews only."
          : "No reviews this month."}
      </p>
      <section>
        <div className="row">
          <h2>
            Employee directory <small>{visible.length}</small>
          </h2>
          <div className="filters">
            <input
              type="search"
              placeholder="Search employees"
              aria-label="Search employees"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            <select
              aria-label="Status"
              value={filter}
              onChange={(e) => select(e.target.value)}
            >
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="reviewed">Reviewed</option>
            </select>
          </div>
        </div>
        {visible.map((e) => (
          <div className="person" key={e.id}>
            <b>
              <span className="avatar">{e.displayName.slice(-2)}</span>
              {e.displayName}
            </b>
            <span className={"chip " + e.status}>{e.status}</span>
            <a
              aria-label={(e.review ? "View " : "Review ") + e.displayName}
              href={
                "/manager/reviews/" +
                (e.review ? "view" : "new") +
                "?month=" +
                t.month +
                "&employeeId=" +
                e.id
              }
            >
              {e.review ? "View" : "Review"}
              <ArrowRight />
            </a>
          </div>
        ))}
        {!visible.length && <p>No employees match this selection.</p>}
      </section>
      {!!t.reviewedCount && (
        <Insights
          title="Team intelligence"
          feature="team-insights"
          month={t.month}
        />
      )}
    </>
  );
}
