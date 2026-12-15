import { useState } from "react";
import type { Project, CostWorkbook, CostConsultant } from "../../types";
import { Table, Field, Modal } from "../ui";
import { costMoney } from "../../utils/projectCostTotals";
export default function PlanningCosts({
  project,
  onSave,
  readOnly = false,
}: {
  project: Project;
  onSave?: (workbook: CostWorkbook) => void;
  readOnly?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<CostConsultant[]>([]);
  const update = (id: string, patch: Partial<CostConsultant>) =>
    setDraft((rows) =>
      rows.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );
  return (
    <>
      <section className="panel">
        <div className="panel-heading">
          <h2>תכנון ויועצים</h2>
          {onSave && (
            <button
              disabled={readOnly}
              onClick={() => {
                setDraft(
                  structuredClone(project.cost_workbook?.consultants ?? []),
                );
                setEditing(true);
              }}
            >
              עריכה
            </button>
          )}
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
      {editing && onSave && (
        <Modal title="עריכת תכנון ויועצים" onClose={() => setEditing(false)}>
          <form
            className="form-grid"
            onSubmit={(event) => {
              event.preventDefault();
              if (readOnly) return;
              const consultants = draft.map((row) => {
                const balance =
                  row.paid != null ? row.amount - row.paid : row.balance;
                return {
                  ...row,
                  balance,
                  gap:
                    balance != null && row.forecast != null
                      ? balance - row.forecast
                      : row.gap,
                };
              });
              const base = project.cost_workbook ?? {
                filename: "הזנה ידנית",
                imported_at: new Date().toISOString(),
                consultants: [],
                consultants_total: null,
                additional_costs: [],
                variance_total: null,
                fees: null,
                vat_rate: null,
                approved_budget: null,
                source_before_vat: null,
                source_vat: null,
                source_including_vat: null,
              };
              onSave({
                ...base,
                consultants,
                consultants_total: consultants.reduce(
                  (sum, row) => sum + row.amount,
                  0,
                ),
              });
              setEditing(false);
            }}
          >
            {draft.map((row) => (
              <fieldset className="full office-response-editor" key={row.id}>
                <Field label="יועץ">
                  <input
                    required
                    value={row.name}
                    onChange={(event) =>
                      update(row.id, { name: event.target.value })
                    }
                  />
                </Field>
                <Field label="מספר הזמנה">
                  <input
                    value={row.order}
                    onChange={(event) =>
                      update(row.id, { order: event.target.value })
                    }
                  />
                </Field>
                <Field label="שכר טרחה נטו">
                  <input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={row.amount}
                    onChange={(event) =>
                      update(row.id, { amount: Number(event.target.value) })
                    }
                  />
                </Field>
                <Field label="שולם">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={row.paid ?? ""}
                    onChange={(event) =>
                      update(row.id, {
                        paid:
                          event.target.value === ""
                            ? null
                            : Number(event.target.value),
                      })
                    }
                  />
                </Field>
                <Field label="צפי תשלומים שנותרו">
                  <input
                    type="number"
                    step="0.01"
                    value={row.forecast ?? ""}
                    onChange={(event) =>
                      update(row.id, {
                        forecast:
                          event.target.value === ""
                            ? null
                            : Number(event.target.value),
                      })
                    }
                  />
                </Field>
                <Field label="הערות">
                  <input
                    value={row.note ?? ""}
                    onChange={(event) =>
                      update(row.id, { note: event.target.value })
                    }
                  />
                </Field>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((rows) =>
                      rows.filter((item) => item.id !== row.id),
                    )
                  }
                >
                  הסרת יועץ
                </button>
              </fieldset>
            ))}
            <button
              type="button"
              onClick={() =>
                setDraft((rows) => [
                  ...rows,
                  {
                    id: crypto.randomUUID(),
                    name: "",
                    order: "",
                    rate: null,
                    basis: null,
                    amount: 0,
                  },
                ])
              }
            >
              הוספת יועץ
            </button>
            <div className="full form-actions">
              <button className="primary" disabled={readOnly}>
                שמירה
              </button>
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
