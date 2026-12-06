import type { Project, ProjectCost } from "../types";

export const costMoney = (value: number | null) =>
  value === null
    ? "לא הוזן"
    : new Intl.NumberFormat("he-IL", {
        style: "currency",
        currency: "ILS",
        maximumFractionDigits: 0,
      }).format(value);

export function projectCostTotals(project: Project, costs: ProjectCost[]) {
  const source = project.cost_workbook;
  const contract = costs.length
    ? costs.reduce((sum, row) => sum + row.contractual, 0)
    : null;
  const consultants = source?.consultants_total ?? null;
  const variance =
    project.variance_items !== undefined
      ? project.variance_items.reduce((sum, row) => sum + (row.amount ?? 0), 0)
      : (source?.variance_total ?? null);
  const additional = (source?.additional_costs ?? []).reduce(
    (sum, row) => sum + row.amount,
    0,
  );
  const unpriced = (project.variance_items ?? []).filter(
    (row) => row.amount === null,
  ).length;
  const beforeVat =
    contract !== null && consultants !== null && variance !== null
      ? contract + consultants + variance + additional
      : null;
  const vat =
    beforeVat !== null && source?.vat_rate != null
      ? beforeVat * source.vat_rate
      : null;
  // Excel SUM treats a blank fee as no addition; retain the missing fee label below.
  const includingVat =
    beforeVat !== null && vat !== null
      ? beforeVat + vat + (source?.fees ?? 0)
      : null;
  return {
    contract,
    consultants,
    variance,
    additional,
    unpriced,
    beforeVat,
    vat,
    includingVat,
  };
}
