import { useState } from "react";
import type {
  CostVarianceItem,
  Project,
  ProjectCost,
  CostWorkbook,
} from "../../types";
import { Badge, Field, Modal, Table } from "../ui";
import ContractorInvoices from "./ContractorInvoices";
import ModuleTabs from "../ui/ModuleTabs";
import CreateSkillAction from "../ui/CreateSkillAction";
import CostOverview from "./CostOverview";
import PlanningCosts from "./PlanningCosts";
import CostVarianceTable from "./CostVarianceTable";
import CostVarianceItems from "./CostVarianceItems";
import CostWorkbookImport from "./CostWorkbookImport";
import type { ProjectCostImport } from "../../utils/importProjectCosts";
import { costsWorkbook, downloadExcel } from "../../utils/excel";
const currency = (value: number) =>
  new Intl.NumberFormat("he-IL", {
    style: "currency",
    currency: "ILS",
    maximumFractionDigits: 0,
  }).format(value);
const numericFields = [
  { key: "contractual", label: "סכום חוזי" },
  { key: "approved", label: "סכום מאושר" },
  { key: "actual", label: "ביצוע בפועל" },
  { key: "exceptions", label: "חריגים" },
] as const;

const tabs = [
  { id: "summary", label: "ריכוז" },
  { id: "planning", label: "תכנון" },
  { id: "variance", label: "פלוס מינוס" },
  { id: "invoices", label: "חשבונות קבלן" },
] as const;
export default function Costs({
  project,
  costs,
  sourceBudget,
  onSave,
  onVarianceSave,
  onImport,
  onInvoicesSave,
  onPlanningSave,
  readOnly = false,
}: {
  onPlanningSave: (workbook: CostWorkbook) => void;
  readOnly?: boolean;
  project: Project;
  costs: ProjectCost[];
  sourceBudget: number | null;
  onSave: (costs: ProjectCost[]) => void;
  onVarianceSave: (items: CostVarianceItem[]) => void;
  onImport: (data: ProjectCostImport) => void;
  onInvoicesSave: (
    invoices: NonNullable<Project["contractor_invoices"]>,
  ) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(costs);
  const [error, setError] = useState("");
  const [view, setView] = useState<
    "summary" | "planning" | "variance" | "invoices"
  >("summary");
  const [comparison, setComparison] = useState<"approved" | "actual">(
    "approved",
  );
  const sum = (key: "contractual" | "approved" | "actual" | "exceptions") =>
    costs.reduce((total, cost) => total + cost[key], 0);
  const hasDemo = costs.some((cost) => cost.data_source === "demo");
  const update = (
    id: string,
    field: "contractual" | "approved" | "actual" | "exceptions" | "note",
    value: string,
  ) =>
    setDraft((rows) =>
      rows.map((cost) =>
        cost.id === id
          ? {
              ...cost,
              [field]: field === "note" ? value : Number(value),
              data_source: "manual",
              ...(field !== "note" &&
              (cost.note.startsWith("חלוקה להדגמה") ||
                cost.note === "נתוני עלויות לדוגמה")
                ? { note: "" }
                : {}),
            }
          : cost,
      ),
    );

  const context = tabs.find((tab) => tab.id === view)!.label;
  return (
    <>
      <div className="section-heading costs-heading">
        <div>
          <h2>עלויות פרויקט</h2>
          <p className="muted">ריכוז עלויות, תכנון ויועצים וחריגים</p>
        </div>
        <button
          onClick={() => {
            try {
              downloadExcel(
                costsWorkbook(project, costs, sourceBudget, comparison),
                "עלויות-" + project.name,
              );
              setError("");
            } catch {
              setError("לא ניתן להפיק קובץ אקסל. נסה שוב.");
            }
          }}
        >
          ייצוא לאקסל
        </button>
      </div>
      <ModuleTabs
        items={tabs}
        value={view}
        onChange={setView}
        label="לשוניות עלויות פרויקט"
        prefix="project-costs"
      />
      <div
        id={"project-costs-panel-" + view}
        role="tabpanel"
        aria-labelledby={"project-costs-tab-" + view}
      >
        <div className="project-tab-toolbar">
          <h3>{context}</h3>
          <div className="inline-actions">
            {view !== "invoices" && (
              <CostWorkbookImport
                label="העלאת קובץ"
                disabled={readOnly}
                projectId={project.id}
                onSave={onImport}
              />
            )}
            <CreateSkillAction
              context={"עלויות · " + context}
              projectName={project.name}
              scope={project.id + "-costs-" + view}
            />
            {view === "summary" && (
              <button
                className="primary"
                disabled={readOnly || !costs.length}
                onClick={() => {
                  setDraft(costs.map((cost) => ({ ...cost })));
                  setEditing(true);
                }}
              >
                עריכה
              </button>
            )}
          </div>
        </div>
        {hasDemo && (
          <p className="demo-cost-notice">
            נתוני הדגמה — ניתן להחליף באמצעות יבוא קובץ עלויות.
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {view === "invoices" && (
          <ContractorInvoices
            invoices={project.contractor_invoices ?? []}
            onSave={onInvoicesSave}
            readOnly={readOnly}
          />
        )}
        {view === "planning" && (
          <PlanningCosts
            project={project}
            onSave={onPlanningSave}
            readOnly={readOnly}
          />
        )}
        {view === "summary" && (
          <>
            <CostOverview project={project} costs={costs} />
            <details className="panel cost-detail-toggle">
              <summary>פירוט עלויות לפי פרקים</summary>{" "}
              <Table
                caption="עלויות פרויקט לפי פרקים"
                headers={[
                  "פרק",
                  "סכום חוזי",
                  "סכום מאושר",
                  "ביצוע בפועל",
                  "חריגים",
                  "הערות",
                ]}
              >
                {costs.map((cost) => (
                  <tr key={cost.id}>
                    <td className="strong">
                      {cost.chapter}
                      <small className="cell-sub">
                        {cost.data_source === "import"
                          ? "ייבוא מאקסל"
                          : cost.data_source === "manual"
                            ? "הוזן ידנית"
                            : "נתון הדגמה"}
                      </small>
                    </td>
                    <td className="money">{currency(cost.contractual)}</td>
                    <td className="money">{currency(cost.approved)}</td>
                    <td className="money">{currency(cost.actual)}</td>
                    <td
                      className={
                        cost.exceptions ? "warning-text money" : "muted money"
                      }
                    >
                      {currency(cost.exceptions)}
                    </td>
                    <td>{cost.note || "—"}</td>
                  </tr>
                ))}
                {!costs.length && (
                  <tr>
                    <td colSpan={6}>
                      טרם הוזנו עלויות. ניתן לייבא קובץ עלויות לפרויקט.
                    </td>
                  </tr>
                )}
                {!!costs.length && (
                  <tr className="total-row">
                    <td>סה״כ</td>
                    <td className="money">{currency(sum("contractual"))}</td>
                    <td className="money">{currency(sum("approved"))}</td>
                    <td className="money">{currency(sum("actual"))}</td>
                    <td className="money">{currency(sum("exceptions"))}</td>
                    <td />
                  </tr>
                )}
              </Table>
            </details>
          </>
        )}
        {view === "variance" && (
          <>
            <CostVarianceItems
              items={project.variance_items ?? []}
              onSave={onVarianceSave}
              readOnly={readOnly}
            />
            <details className="panel cost-detail-toggle">
              <summary>השוואה לחוזה לפי פרקים</summary>
              <label>
                השוואה לחוזה{" "}
                <select
                  value={comparison}
                  onChange={(event) =>
                    setComparison(event.target.value as typeof comparison)
                  }
                >
                  <option value="approved">סכום מאושר</option>
                  <option value="actual">ביצוע בפועל</option>
                </select>
              </label>
              <CostVarianceTable costs={costs} comparison={comparison} />
            </details>
          </>
        )}
      </div>
      {editing && (
        <Modal
          title={`עריכת עלויות · ${project.name}`}
          onClose={() => setEditing(false)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (
                draft.some((cost) =>
                  numericFields.some(
                    (field) =>
                      !Number.isFinite(cost[field.key]) || cost[field.key] < 0,
                  ),
                )
              )
                return;
              onSave(draft);
              setEditing(false);
            }}
          >
            {draft.map((cost) => (
              <fieldset className="cost-edit-chapter" key={cost.id}>
                <legend>
                  {cost.chapter}
                  {cost.data_source === "demo" && <Badge>הדגמה</Badge>}
                </legend>
                <div className="form-grid">
                  {numericFields.map((field) => (
                    <Field key={field.key} label={`${field.label} (ש״ח)`}>
                      <input
                        required
                        type="number"
                        min="0"
                        step="0.01"
                        value={cost[field.key]}
                        onChange={(e) =>
                          update(cost.id, field.key, e.target.value)
                        }
                      />
                    </Field>
                  ))}
                  <Field label="הערות" className="full">
                    <input
                      value={cost.note}
                      onChange={(e) => update(cost.id, "note", e.target.value)}
                    />
                  </Field>
                </div>
              </fieldset>
            ))}
            <div className="form-actions">
              <button className="primary">שמירת עלויות</button>
              <button type="button" onClick={() => setEditing(false)}>
                ביטול
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
