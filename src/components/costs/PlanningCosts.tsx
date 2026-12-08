import type { Project } from "../../types";
import { Table } from "../ui";
import { costMoney } from "../../utils/projectCostTotals";
export default function PlanningCosts({ project }: { project: Project }) {
  return (
    <section className="panel">
      <div className="panel-heading">
        <h2>תכנון ויועצים</h2>
      </div>
      <Table
        caption="עלויות יועצים"
        headers={[
          "יועץ",
          "מספר הזמנה",
          "שיעור שכ״ט",
          "בסיס לחישוב",
          "שכר טרחה",
          "שולם",
          "יתרת הזמנה",
          "צפי תשלומים שנותרו",
          "חוסר / עודף בהזמנה",
          "הערות",
        ]}
      >
        {(project.cost_workbook?.consultants ?? []).map((row) => (
          <tr key={row.id}>
            <th scope="row">{row.name}</th>
            <td>{row.order || "—"}</td>
            <td>
              {row.rate === null
                ? row.rate_label || "לא צוין"
                : `${(row.rate * 100).toFixed(3)}%`}
            </td>
            <td>{costMoney(row.basis)}</td>
            <td>{costMoney(row.amount)}</td>
            <td>{costMoney(row.paid ?? null)}</td>
            <td>{costMoney(row.balance ?? null)}</td>
            <td>{costMoney(row.forecast ?? null)}</td>
            <td>{costMoney(row.gap ?? null)}</td>
            <td>{row.note || "—"}</td>
          </tr>
        ))}
        {!project.cost_workbook?.consultants.length && (
          <tr>
            <td colSpan={10}>
              טרם הוזנו נתוני יועצים. ניתן לייבא קובץ עלויות.
            </td>
          </tr>
        )}
      </Table>
    </section>
  );
}
