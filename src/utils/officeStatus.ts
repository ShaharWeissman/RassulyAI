import type {
  OfficeProjectStatus,
  Project,
  ProjectCost,
  FinancialScopeSource,
} from "../types";

// Lists from the supplied status workbook (the lookup worksheet).
export const generalStatusOptions = [
  "תכנון - תבע",
  "תכנון - קביעת פרוגרמה",
  "תכנון - הכנה ואישור תוכנית אדריכלית",
  "תכנון - תכנון ראשוני",
  "תכנון - תכנון מפורט",
  "תכנון - הכנת חומר למכרז",
  "מכרז - סיור קבלנים",
  "מכרז - התקשרות עם קבלן נבחר",
  "ביצוע - התנעת ביצוע וטיפול בהכנות מקדימות",
  "ביצוע - ביצוע שוטף",
  "ביצוע - מסירות",
  "ביצוע - נמסר - התחשבנות סופית",
  "ביצוע - נמסר -  שנת בדק",
  'אחר - פירוט ב"סטטוס מפורט"',
] as const;
export const financialScopeSources: FinancialScopeSource[] = [
  "ראשוני",
  "מפורט",
  "אומדן למכרז",
  "חוזה",
  "טבלת עלויות",
  "אחר",
];
export const statusToday = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jerusalem" }).format(
    new Date(),
  );
export const statusDate = (date: string) =>
  date
    ? new Intl.DateTimeFormat("he-IL", { timeZone: "UTC" }).format(
        new Date(date + "T12:00:00Z"),
      )
    : "טרם נקבע";
export const statusBlockers = (status: OfficeProjectStatus) =>
  status.blocker_responses?.map((row) => row.problem) ??
  status.blockers ??
  (status.major_issues ? [status.major_issues] : []);
export const statusResponses = (status: OfficeProjectStatus) =>
  status.blocker_responses ??
  statusBlockers(status).map((problem) => ({
    problem,
    solution:
      statusBlockers(status).length === 1
        ? (status.proposed_solution ?? "")
        : "",
  }));
export const statusSolutions = (status: OfficeProjectStatus) =>
  status.blocker_responses
    ? status.blocker_responses
        .map((row, index) => `${index + 1}. ${row.solution}`)
        .join("\n\n")
    : (status.proposed_solution ?? "");
export const defaultScheduleNotes = "";
export const defaultBudgetNotes = "נמשך מהיקף כספי פחות חשבון קבלן מצטבר";

export function officeFinancials(
  project: Project,
  costs: ProjectCost[],
  status: OfficeProjectStatus,
) {
  const auto =
    !status.budget_source &&
    status.budget_mode !== "manual" &&
    !!project.cost_workbook &&
    costs.some(
      (row) => row.project_id === project.id && row.data_source === "import",
    );
  const source = auto ? "טבלת עלויות" : status.budget_source;
  const rows = costs.filter(
    (c) =>
      c.project_id === project.id &&
      c.data_source !== "demo" &&
      !(
        c.note === "טרם הוזנו עלויות" &&
        [c.contractual, c.approved, c.actual, c.exceptions].every(
          (v) => v === 0,
        )
      ),
  );
  const contract = rows.length
    ? rows.reduce((sum, row) => sum + row.contractual, 0)
    : null;
  const change =
    project.variance_items !== undefined
      ? project.variance_items.reduce((sum, row) => sum + (row.amount ?? 0), 0)
      : (project.cost_workbook?.variance_total ?? null);
  const uploaded = source ? status.financial_inputs?.[source] : undefined;
  const linked = source === "טבלת עלויות" && status.budget_mode !== "manual";
  let scope: number | null = null;
  let origin = "טרם נבחר מקור להיקף הכספי";
  if (status.budget_mode === "manual") {
    scope = status.budget;
    origin = "מילוי עצמאי · נטו עלויות הקמה";
  } else if (!source) {
    scope = status.budget;
    origin = "נתון קיים מהסטטוס הקודם · יש לבחור מקור";
  } else if (source === "אחר") {
    scope = status.budget;
    origin = "הקלדה ידנית";
  } else if (source === "טבלת עלויות") {
    scope =
      contract !== null && change !== null
        ? contract + change
        : auto
          ? status.budget
          : null;
    origin =
      contract === null || change === null
        ? auto
          ? "נתון קודם · חסרים נתוני עלויות"
          : "חסרים נתוני חוזה או פלוס מינוס"
        : (project.cost_workbook?.filename ?? "עלויות פרויקט") +
          " · חוזה + פלוס מינוס, ללא תכנון, יועצים ומע״מ";
  } else if (uploaded) {
    scope = uploaded.amount;
    origin = uploaded.filename;
  } else if (source === "חוזה") {
    scope = contract;
    origin = "עלויות פרויקט · סך החוזה הקבלני נטו";
  } else
    origin =
      "נדרש קובץ " +
      (source === "אומדן למכרז" ? "כתב כמויות למכרז" : "הערכת עלות " + source);
  const invoices = (project.contractor_invoices ?? []).filter(
    (i) =>
      i.basis === "cumulative" &&
      i.net_total != null &&
      Number.isFinite(i.net_total),
  );
  const latest = [...invoices].sort(
    (a, b) =>
      (b.date || b.imported_at.slice(0, 10)).localeCompare(
        a.date || a.imported_at.slice(0, 10),
      ) || b.imported_at.localeCompare(a.imported_at),
  )[0];
  const cumulative = latest?.net_total ?? null;
  const execution =
    project.project_type === "ביצוע" || status.short_status.startsWith("ביצוע");
  return {
    source: auto && (contract === null || change === null) ? undefined : source,
    linked: linked && (!auto || (contract !== null && change !== null)),
    scope,
    origin,
    cumulative,
    invoice: latest,
    execution,
    remaining: !execution
      ? null
      : status.remaining_mode === "manual"
        ? (status.remaining_amount ?? null)
        : scope !== null && cumulative !== null
          ? scope - cumulative
          : null,
    unpriced:
      status.budget_mode !== "manual" &&
      source === "טבלת עלויות" &&
      (project.variance_items ?? []).some((row) => row.amount === null),
  };
}

export const officeStatusHeaders = [
  "מסד",
  "פרויקט",
  "סטטוס כללי",
  "לו״ז לגמר השלב",
  "הערות ללו״ז לגמר השלב",
  "היקף כספי (נטו עלויות הקמה)",
  "מקור ההיקף הכספי",
  "הערות להיקף הכספי",
  "יתרה לביצוע",
  "סטטוס מפורט",
  "הגורם הנדרש לעדכון",
  "בעיה / חסם (עד 2, בתמצית)",
  "פתרון מוצע",
  "תאריך בדיקה ועדכון אחרון",
] as const;
