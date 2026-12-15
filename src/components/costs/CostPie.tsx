import { useState } from "react";
import type { ProjectCost } from "../../types";

const colors = ["#177F8C", "#344D68", "#6D8984", "#9D8963", "#879BAB"];
const currency = (value: number) =>
  new Intl.NumberFormat("he-IL", {
    style: "currency",
    currency: "ILS",
    maximumFractionDigits: 0,
  }).format(value);
export default function CostPie({
  costs,
  title = "חלוקה לפי פרקים",
  parts,
  fixedContract = false,
}: {
  costs: ProjectCost[];
  title?: string;
  parts?: { label: string; amount: number | null }[];
  fixedContract?: boolean;
}) {
  const [metric, setMetric] = useState<"contractual" | "approved" | "actual">(
    "contractual",
  );
  const rows = parts
    ? parts
        .filter((part) => part.amount !== null)
        .map((part, index) => ({
          id: "part-" + index,
          chapter: part.label,
          contractual: part.amount!,
          approved: part.amount!,
          actual: part.amount!,
        }))
    : costs;
  const total = rows.reduce((sum, cost) => sum + cost[metric], 0);
  const positive = rows.reduce(
    (sum, cost) => sum + Math.max(0, cost[metric]),
    0,
  );
  const missing = parts?.some((part) => part.amount === null);
  const negative = rows.some((cost) => cost[metric] < 0);
  let angle = -Math.PI / 2;
  const sectors = rows.map((cost, index) => {
    const fraction = positive ? Math.max(0, cost[metric]) / positive : 0;
    const start = angle;
    angle += fraction * Math.PI * 2;
    const end = angle,
      r = 94,
      x = 120,
      y = 120;
    const path = `M ${x} ${y} L ${x + r * Math.cos(start)} ${y + r * Math.sin(start)} A ${r} ${r} 0 ${fraction > 0.5 ? 1 : 0} 1 ${x + r * Math.cos(end)} ${y + r * Math.sin(end)} Z`;
    return { cost, index, fraction, path, middle: (start + end) / 2 };
  });
  return (
    <section className="panel padded cost-pie-panel">
      <h2>{title}</h2>
      {!parts && !fixedContract && (
        <label className="pie-metric">
          הצגה לפי
          <select
            value={metric}
            onChange={(e) => setMetric(e.target.value as typeof metric)}
          >
            <option value="contractual">סכום חוזי</option>
            <option value="approved">סכום מאושר</option>
            <option value="actual">ביצוע בפועל</option>
          </select>
        </label>
      )}
      <svg
        className="cost-pie"
        viewBox="0 0 240 240"
        role="img"
        aria-label={
          title + " · " + (rows.length ? currency(total) : "טרם הוזנו נתונים")
        }
      >
        <title>{title}</title>
        {!positive ? (
          <circle cx="120" cy="120" r="94" fill="#e8eeec" />
        ) : (
          sectors
            .filter((s) => s.fraction > 0)
            .map((s) => (
              <g key={s.cost.id}>
                {s.fraction >= 0.999999 ? (
                  <circle
                    cx="120"
                    cy="120"
                    r="94"
                    fill={colors[s.index % colors.length]}
                  />
                ) : (
                  <path
                    d={s.path}
                    fill={colors[s.index % colors.length]}
                    stroke="white"
                    strokeWidth="2"
                  />
                )}
                <title>
                  {`${s.cost.chapter}: ${currency(s.cost[metric])} (${(s.fraction * 100).toFixed(1)}%)`}
                </title>
                {s.fraction >= 0.07 && (
                  <text
                    x={120 + 61 * Math.cos(s.middle)}
                    y={124 + 61 * Math.sin(s.middle)}
                    textAnchor="middle"
                    fill="white"
                    fontSize="12"
                    fontWeight="600"
                  >
                    {Math.round(s.fraction * 100)}%
                  </text>
                )}
              </g>
            ))
        )}
      </svg>
      <div className="pie-total">
        <span>סה״כ</span>
        <strong>{rows.length ? currency(total) : "טרם הוזנו נתונים"}</strong>
      </div>
      <ul className="pie-legend">
        {sectors.map((s) => (
          <li key={s.cost.id}>
            <span
              className="legend-dot"
              style={{ background: colors[s.index % colors.length] }}
            />
            <span>{s.cost.chapter}</span>
            <strong>{currency(s.cost[metric])}</strong>
          </li>
        ))}
      </ul>
      {parts && <p className="muted">לפני מע״מ ואגרות.</p>}
      {missing && (
        <p className="notice">
          חסרים רכיבי עלות. העוגה מציגה את הנתונים שהוזנו בלבד.
        </p>
      )}
      {negative && (
        <p className="notice">
          סכומים שליליים מוצגים כקיזוז במקרא ובסה״כ; אחוזי העוגה מתייחסים
          לרכיבים החיוביים בלבד.
        </p>
      )}
      {!positive && <p className="muted">הזנת סכומים תציג את החלוקה בעוגה.</p>}
    </section>
  );
}
