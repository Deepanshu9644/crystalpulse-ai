import { useState } from "react";
import { Sparkles } from "lucide-react";
import { api, explain } from "./http";
type Insight = { text: string; evidenceIds: string[] };
type Answer = {
  meta: { cached: boolean; evidence: { id: string; label: string }[] };
} & Record<string, Insight | Insight[]>;
export default function Insights({
  feature,
  month,
  title,
}: {
  feature: string;
  month: string;
  title: string;
}) {
  const [result, set] = useState<Answer>(),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  return (
    <section className="ai">
      <div className="row">
        <h2>
          <Sparkles />
          {title}
        </h2>
        <button
          disabled={busy}
          onClick={async () => {
            wait(true);
            fail("");
            try {
              set(await api<Answer>("ai/" + feature, { month }));
            } catch (e) {
              fail(explain(e));
            } finally {
              wait(false);
            }
          }}
        >
          {busy ? "Generating…" : "Generate insights"}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {result && (
        <div aria-live="polite">
          <small>
            AI suggestion · {result.meta.cached ? "Cached" : "Generated"} ·
            Check against your scores
          </small>
          {Object.keys(result)
            .filter((k) => k !== "meta")
            .map((k) => {
              const a = result[k],
                items = Array.isArray(a) ? a : [a];
              return items.length ? (
                <article key={k}>
                  <b className="capitalize">{k.replace(/([A-Z])/g, " $1")}</b>
                  {items.map((item, i) => (
                    <p key={i}>
                      {item.text}
                      <small>
                        {item.evidenceIds
                          .map(
                            (id) =>
                              result.meta.evidence.find((x) => x.id === id)
                                ?.label,
                          )
                          .join(" · ")}
                      </small>
                    </p>
                  ))}
                </article>
              ) : null;
            })}
        </div>
      )}
    </section>
  );
}
