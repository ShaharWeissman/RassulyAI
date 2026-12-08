import "../../styles/project-modules.css";
import type { Project, ProjectCost } from "../../types";
import { projectCostTotals, costMoney } from "../../utils/projectCostTotals";
export default function ProjectCostSummary({
  project,
  costs,
  compact = false,
}: {
  project: Project;
  costs: ProjectCost[];
  compact?: boolean;
}) {
  const totals = projectCostTotals(project, costs);
  const extras = project.cost_workbook?.additional_costs ?? [];
  const allocation =
    extras.find((row) => row.label.includes("הקצב"))?.amount ?? null;
  const preliminary =
    extras.find((row) => row.label.includes("שלב מקדים"))?.amount ?? null;
  const other = extras.filter(
    (row) => !row.label.includes("הקצב") && !row.label.includes("שלב מקדים"),
  );
  return (
    <section
      className={`panel padded project-cost-summary${compact ? " project-cost-summary--compact" : ""}`}
    >
      <div className="section-heading">
        <h2>ריכוז עלויות הפרויקט</h2>
        {!compact && (
          <span className="muted">
            {project.cost_workbook?.filename ?? "טרם יובא קובץ עלויות"}
          </span>
        )}
      </div>
      <div className="cost-summary">
        {(compact
          ? ([
              ["חוזה קבלן", totals.contract],
              ["תקציב מאושר", project.cost_workbook?.approved_budget ?? null],
              ["תכנון ויועצים", totals.consultants],
              ["פלוס / מינוס", totals.variance],
              ["הקצב", allocation],
            ] as const)
          : ([
              ["חוזה קבלן", totals.contract],
              ["תקציב מאושר", project.cost_workbook?.approved_budget ?? null],
              ["תכנון ויועצים", totals.consultants],
              ["פלוס / מינוס", totals.variance],
              ["הקצב", allocation],
              ["שלב מקדים", preliminary],
              [
                "עלויות נוספות",
                other.length
                  ? other.reduce((sum, row) => sum + row.amount, 0)
                  : null,
              ],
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
            ] as const)
        ).map(([label, value]) => (
          <div key={label}>
            <span className="muted">{label}</span>
            <strong>{costMoney(value)}</strong>
          </div>
        ))}
      </div>
      {!compact && project.cost_workbook && (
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
