import type { Project, ProjectCost } from "../../types";
import { Table } from "../ui";
import { costMoney, projectCostTotals } from "../../utils/projectCostTotals";
import CostPie from "./CostPie";
export default function CostOverview({
  project,
  costs,
}: {
  project: Project;
  costs: ProjectCost[];
}) {
  const totals = projectCostTotals(project, costs);
  const parts = [
    { label: "חוזה קבלן", amount: totals.contract },
    { label: "פלוס / מינוס", amount: totals.variance },
    { label: "שכ״ט מתכננים ויועצים", amount: totals.consultants },
    ...(project.cost_workbook?.additional_costs ?? []),
  ];
  const rows: {
    label: string;
    amount: number | null;
    note: string;
    total?: boolean;
    grand?: boolean;
  }[] = [
    ...costs.map((cost) => ({
      label: cost.chapter,
      amount: cost.contractual,
      note: cost.note,
    })),
    {
      label: "סה״כ חוזה קבלן",
      amount: totals.contract,
      note: "סכום פרקי החוזה בלבד",
      total: true,
    },
    ...(project.cost_workbook?.additional_costs ?? []).map((row) => ({
      ...row,
      note: "מתוך גיליון הריכוז",
    })),
    {
      label: "שכ״ט מתכננים ויועצים",
      amount: totals.consultants,
      note: "סך התכנון והיועצים",
    },
    {
      label: "פלוס / מינוס",
      amount: totals.variance,
      note: "כולל סעיפים מתומחרים שטרם אושרו",
    },
    {
      label: "סה״כ לפני מע״מ",
      amount: totals.beforeVat,
      note: "חוזה + תכנון + פלוס / מינוס + עלויות נוספות",
      total: true,
    },
    {
      label: "מע״מ",
      amount: totals.vat,
      note:
        project.cost_workbook?.vat_rate != null
          ? String(project.cost_workbook.vat_rate * 100) + "%"
          : "טרם הוזן שיעור מע״מ",
    },
    {
      label: "אגרות",
      amount: project.cost_workbook?.fees ?? null,
      note: "אגרות שנוספו בנפרד במקור",
    },
    {
      label: "סה״כ כולל מע״מ",
      amount: totals.includingVat,
      note: "כולל האגרות שהוזנו",
      grand: true,
    },
  ];
  return (
    <div className="cost-overview-layout cost-register-layout">
      <section className="panel cost-register">
        <div className="panel-heading">
          <div>
            <h2>ריכוז עלויות הפרויקט</h2>
            <p className="muted">
              {project.cost_workbook?.filename ||
                "ריכוז פרקי החוזה ורכיבי העלות"}
            </p>
          </div>
        </div>
        <Table
          caption="ריכוז עלויות לפי פרקי חוזה ורכיבי הפרויקט"
          headers={["סעיף", "סכום", "הערות"]}
        >
          {rows.map((row, index) => (
            <tr
              key={index}
              className={
                row.grand
                  ? "cost-register-grand"
                  : row.total
                    ? "cost-register-subtotal"
                    : ""
              }
            >
              <th scope="row">{row.label}</th>
              <td className="money">{costMoney(row.amount)}</td>
              <td className="muted">{row.note || "—"}</td>
            </tr>
          ))}
        </Table>
        {!costs.length && <p className="notice">טרם הוזנו פרקי חוזה קבלן.</p>}
        {totals.unpriced > 0 && (
          <p className="notice">
            {totals.unpriced} סעיפים טרם תומחרו ואינם כלולים בסכומים.
          </p>
        )}
        {project.cost_workbook?.approved_budget != null && (
          <p className="muted padded">
            תקציב מאושר להשוואה:{" "}
            {costMoney(project.cost_workbook.approved_budget)}. התקציב אינו נוסף
            לסיכום העלויות.
          </p>
        )}
      </section>
      <aside className="cost-chart-stack">
        <CostPie costs={costs} title="עלויות לפי פרקי החוזה" fixedContract />
        <CostPie costs={[]} title="הרכב עלות הפרויקט" parts={parts} />
      </aside>
    </div>
  );
}
