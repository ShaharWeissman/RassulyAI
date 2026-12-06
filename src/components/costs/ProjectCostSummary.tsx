import type { Project, ProjectCost } from "../../types";
import { projectCostTotals, costMoney } from "../../utils/projectCostTotals";
export default function ProjectCostSummary({
  project,
  costs,
}: {
  project: Project;
  costs: ProjectCost[];
}) {
  const totals = projectCostTotals(project, costs);
  return (
    <section className="panel padded project-cost-summary">
      <div className="section-heading">
        <h2>ריכוז עלויות הפרויקט</h2>
        <span className="muted">
          {project.cost_workbook?.filename ?? "טרם יובא קובץ עלויות"}
        </span>
      </div>
      <div className="cost-summary">
        {(
          [
            ["חוזה קבלן", totals.contract],
            ["תקציב מאושר", project.cost_workbook?.approved_budget ?? null],
            ["תכנון ויועצים", totals.consultants],
            ["פלוס / מינוס", totals.variance],
            ...(project.cost_workbook?.additional_costs ?? []).map(
              (row) => [row.label, row.amount] as const,
            ),
            ["סה״כ ללא מע״מ", totals.beforeVat],
            ["אגרות", project.cost_workbook?.fees ?? null],
            ["מע״מ", totals.vat],
            ["סה״כ כולל מע״מ", totals.includingVat],
            [
              "יתרה מול תקציב לפני מע״מ",
              project.cost_workbook?.approved_budget != null &&
              totals.beforeVat !== null
                ? project.cost_workbook.approved_budget -
                  totals.beforeVat -
                  (project.cost_workbook.fees ?? 0)
                : null,
            ],
          ] as const
        ).map(([label, value]) => (
          <div key={label}>
            <span className="muted">{label}</span>
            <strong>{costMoney(value)}</strong>
          </div>
        ))}
      </div>
      {project.cost_workbook && (
        <p className="muted">
          סכומי המקור נקראו מהערכים השמורים באקסל. סה״כ כולל מע״מ אינו מוסיף
          אגרות שלא הוזנו. סכום פלוס / מינוס כולל גם סעיפים שטרם אושרו.{" "}
          {totals.unpriced > 0 &&
            `${totals.unpriced} סעיפים טרם תומחרו ואינם כלולים בסכומים.`}
        </p>
      )}
    </section>
  );
}
