import type { Project, ProjectCost } from "../../types";
import { costMoney, projectCostTotals } from "../../utils/projectCostTotals";
import CostPie from "./CostPie";
import ProjectCostSummary from "./ProjectCostSummary";

export default function CostOverview({
  project,
  costs,
}: {
  project: Project;
  costs: ProjectCost[];
}) {
  const totals = projectCostTotals(project, costs);
  const parts: { label: string; amount: number | null }[] = [
    { label: "חוזה קבלן", amount: totals.contract },
    { label: "תכנון ויועצים", amount: totals.consultants },
    { label: "פלוס / מינוס", amount: totals.variance },
    ...(project.cost_workbook?.additional_costs ?? []),
  ];
  const largest = Math.max(
    1,
    ...parts.map((part) => Math.abs(part.amount ?? 0)),
  );
  return (
    <>
      <ProjectCostSummary project={project} costs={costs} compact />
      <div className="cost-overview-layout">
        <section className="panel padded">
          <h3>הרכב עלויות הפרויקט</h3>
          <p className="muted">השוואת מרכיבי העלות · ש״ח לפני מע״מ</p>
          <div className="cost-composition">
            {parts.map((part, index) => (
              <div key={`${index}-${part.label}`}>
                <div className="cost-composition-label">
                  <span>{part.label}</span>
                  <strong>{costMoney(part.amount)}</strong>
                </div>
                <div className="cost-composition-track" aria-hidden="true">
                  <span
                    className={
                      part.amount !== null && part.amount < 0 ? "negative" : ""
                    }
                    style={{
                      width: `${(Math.abs(part.amount ?? 0) / largest) * 100}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
          <dl className="cost-overview-totals">
            {(
              [
                ["סה״כ ללא מע״מ", totals.beforeVat],
                ["מע״מ", totals.vat],
                ["אגרות", project.cost_workbook?.fees ?? null],
                ["סה״כ כולל מע״מ", totals.includingVat],
              ] as const
            ).map(([label, amount]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{costMoney(amount)}</dd>
              </div>
            ))}
          </dl>
          {totals.unpriced > 0 && (
            <p className="notice">
              {totals.unpriced} סעיפים טרם תומחרו ואינם כלולים בסכומים.
            </p>
          )}
        </section>
        <CostPie costs={costs} />
      </div>
    </>
  );
}
