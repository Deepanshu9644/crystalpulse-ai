import { useRouter } from "next/navigation";
import { useState } from "react";
import { Sparkles } from "lucide-react";
import { dimensions, keys, type Person, type Metric, Failure } from "@/domain";
import { api, explain } from "./http";
export default function Review({
  person,
  month,
}: {
  person: Person;
  month: string;
}) {
  const [scores, rate] = useState<Partial<Record<Metric, number>>>({}),
    [notes, write] = useState(""),
    [comment, edit] = useState(""),
    [draft, preview] = useState(""),
    [confirmed, consent] = useState(false),
    [busy, wait] = useState(""),
    [error, fail] = useState(""),
    [check, recheck] = useState(false);
  const router = useRouter();
  const home = "/manager?month=" + month,
    r = person.review,
    base = { scores, reviewMonth: month, employeeId: person.id },
    ready = keys.every((k) => scores[k]);
  async function send(ai: boolean) {
    if (
      !ai &&
      !confirm(
        "Save permanent review for " +
          person.displayName +
          " · " +
          month +
          "?\n" +
          keys.map((k) => dimensions[k] + " " + scores[k]).join(", ") +
          "\n" +
          comment,
      )
    )
      return;
    wait(ai ? "draft" : "save");
    fail("");
    try {
      if (ai)
        preview(
          (
            await api<{ draft: string }>("ai/feedback", {
              ...base,
              notes,
              syntheticDataConfirmed: confirmed,
            })
          ).draft,
        );
      else {
        await api("manager/reviews", { ...base, comment });
        location.replace(home + "&saved=1");
        return;
      }
    } catch (e) {
      fail(explain(e));
      if (
        !ai &&
        (!(e instanceof Failure) || e.status === 409 || e.status >= 500)
      )
        recheck(true);
    }
    wait("");
  }
  return (
    <>
      <small className="eyebrow">Monthly review · {month}</small>
      <h1>{person.displayName}</h1>
      {r ? (
        <section>
          {keys.map((k) => (
            <p key={k}>
              {dimensions[k]} · {r.scores[k]}/5
            </p>
          ))}
          <article>{r.comment}</article>
          <small>{new Date(r.createdAt).toLocaleString()}</small>
          <a href={home}>Back to dashboard</a>
        </section>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(false);
          }}
        >
          <fieldset disabled={!!busy}>
            <section>
              <h2>Performance scores</h2>
              <p>1 needs support · 5 excellent</p>
              {keys.map((k) => (
                <fieldset key={k} className="rating">
                  <legend>{dimensions[k]}</legend>
                  {[1, 2, 3, 4, 5].map((v) => (
                    <label key={v}>
                      <input
                        type="radio"
                        required
                        name={k}
                        value={v}
                        onChange={() => {
                          rate({ ...scores, [k]: v });
                          preview("");
                        }}
                      />
                      {v}
                    </label>
                  ))}
                </fieldset>
              ))}
            </section>
            <section className="ai">
              <h2>
                <Sparkles />
                Feedback assistant
              </h2>
              <label>
                Optional observations · {notes.length}/1000
                <textarea
                  maxLength={1000}
                  value={notes}
                  onChange={(e) => {
                    write(e.target.value);
                    preview("");
                    consent(false);
                  }}
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => consent(e.target.checked)}
                />{" "}
                I confirm these notes are synthetic and can be sent to Gemini.
              </label>
              <button
                type="button"
                disabled={!ready || !confirmed || !notes.trim()}
                onClick={() => send(true)}
              >
                {busy === "draft"
                  ? "Generating…"
                  : draft
                    ? "Regenerate"
                    : "Generate draft"}
              </button>
              {draft && (
                <article>
                  <label>
                    AI suggestion · Verify against observations and scores
                    <textarea
                      value={draft}
                      maxLength={1000}
                      onChange={(e) => preview(e.target.value)}
                    />
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (!comment || confirm("Replace final feedback?")) {
                          edit(draft);
                          preview("");
                        }
                      }}
                    >
                      Use draft
                    </button>
                    <button
                      className="quiet"
                      type="button"
                      onClick={() => preview("")}
                    >
                      Discard
                    </button>
                  </div>
                </article>
              )}
            </section>
            <section>
              <label>
                Manager feedback · {comment.length}/1000
                <textarea
                  required
                  maxLength={1000}
                  placeholder="Use synthetic feedback only"
                  value={comment}
                  onChange={(e) => edit(e.target.value)}
                />
              </label>
              <p>
                Only the final feedback and scores are saved. Reviews cannot be
                edited.
              </p>
              {error && <p role="alert">{error}</p>}
              {check ? (
                <a href={home}>Check saved reviews before retrying</a>
              ) : (
                <div className="flex gap-2">
                  <button disabled={!ready || !comment.trim()}>
                    {busy === "save" ? "Saving…" : "Submit review"}
                  </button>
                  <button
                    className="quiet"
                    type="button"
                    onClick={() => {
                      if (
                        !(comment || notes || Object.keys(scores).length) ||
                        confirm("Discard changes?")
                      )
                        router.push(home);
                    }}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </section>
          </fieldset>
        </form>
      )}
    </>
  );
}
