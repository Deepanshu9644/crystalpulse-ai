import {
  LineChart,
  Line,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { dimensions, keys, shift, type History } from "@/domain";
import { Scores } from "./Manager";
import Insights from "./Insights";
export default function Employee({ data: h }: { data: History }) {
  const { reviews, throughMonth: month, trend: t } = h;
  if (!reviews.length)
    return (
      <section>No reviews yet. Your monthly feedback will appear here.</section>
    );
  const chart = Array.from({ length: 12 }, (_, i) => {
    const m = shift(month, i - 11);
    return { month: m, ...reviews.find((r) => r.reviewMonth === m)?.scores };
  });
  return (
    <>
      <h2>Latest review · {reviews[0].reviewMonth}</h2>
      <div className="cards latest">
        <Scores scores={reviews[0].scores} />
      </div>
      <section>
        <h2>Performance history</h2>
        <p>
          12 months · Gaps indicate missing reviews. Exact scores appear below.
        </p>
        <ResponsiveContainer width="100%" height={280}>
          <LineChart
            data={chart}
            margin={{ top: 10, right: 18, bottom: 6, left: 0 }}
          >
            <CartesianGrid strokeDasharray="4 4" vertical={false} />
            <XAxis
              dataKey="month"
              tickFormatter={(m) => m.slice(-2)}
              stroke="currentColor"
            />
            <YAxis
              width={26}
              domain={[1, 5]}
              ticks={[1, 2, 3, 4, 5]}
              stroke="currentColor"
            />
            <Tooltip contentStyle={{ background: "var(--surface)" }} />
            <Legend />
            {keys.map((k, i) => (
              <Line
                key={k}
                name={dimensions[k]}
                dataKey={k}
                stroke={["var(--primary)", "var(--purple)", "var(--amber)"][i]}
                strokeWidth={2}
                strokeDasharray={["", "6 3", "2 2"][i]}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
        <article>
          <b>
            {t.observedCount} latest reviews · {t.firstMonth} to {t.latestMonth}
          </b>
          {keys.map((k) => (
            <p key={k}>
              {dimensions[k]} · Mean {t.averages[k]?.toFixed(1)} · Change{" "}
              {t.deltas[k] === null
                ? "unavailable"
                : (t.deltas[k] > 0 ? "+" : "") + t.deltas[k]}
            </p>
          ))}
        </article>
      </section>
      <section>
        <h2>Feedback timeline</h2>
        {reviews.map((r) => (
          <article key={r.id}>
            <b>{r.reviewMonth}</b>
            <small>
              {keys
                .map((k) => dimensions[k] + " " + r.scores[k] + "/5")
                .join(" · ")}
            </small>
            <p>{r.comment}</p>
            <small>Submitted {new Date(r.createdAt).toLocaleString()}</small>
          </article>
        ))}
      </section>
      <Insights title="Performance coach" month={month} feature="coach" />
      {reviews.length >= 2 && (
        <Insights title="Trend analysis" month={month} feature="trends" />
      )}
    </>
  );
}
