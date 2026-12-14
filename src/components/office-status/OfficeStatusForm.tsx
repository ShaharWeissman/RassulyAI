import { useState } from "react";
import type {
  OfficeProjectStatus,
  Project,
  ProjectCost,
  FinancialScopeSource,
} from "../../types";
import { Field, Options } from "../ui";
import {
  generalStatusOptions,
  financialScopeSources,
  officeFinancials,
  statusToday,
  statusBlockers,
} from "../../utils/officeStatus";
import { costMoney } from "../../utils/projectCostTotals";
import { importFinancialScope } from "../../utils/importFinancialScope";

export default function OfficeStatusForm({
  value,
  project,
  costs = [],
  scope = "general",
  admin = false,
  onSave,
  onCancel,
}: {
  value: OfficeProjectStatus;
  project: Project;
  costs?: ProjectCost[];
  scope?: "general" | "detailed" | "manager";
  admin?: boolean;
  onSave: (value: OfficeProjectStatus) => void;
  onCancel?: () => void;
}) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [filePreview, setFilePreview] = useState<{
    source: FinancialScopeSource;
    amount: number;
    filename: string;
  }>();
  const financial = officeFinancials(project, costs, draft);
  const blockers = statusBlockers(draft);
  const setBlocker = (index: number, text: string) => {
    const rows = [blockers[0] ?? "", blockers[1] ?? ""];
    rows[index] = text;
    setDraft({ ...draft, blockers: rows });
  };
  return (
    <form
      className="form-grid office-status-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (busy || filePreview || (scope === "manager" && !admin)) return;
        const next = {
          ...draft,
          updated_at: statusToday(),
          manager_notes: admin ? draft.manager_notes : value.manager_notes,
        };
        if (scope === "detailed") {
          next.blockers = blockers.map((text) => text.trim()).filter(Boolean);
          next.major_issues = next.blockers.join("\n\n");
        }
        onSave(next);
      }}
    >
      {scope === "general" && (
        <>
          <Field label="סטטוס כללי · מתוך רשימה" className="full">
            <select
              required
              value={draft.short_status}
              onChange={(e) =>
                setDraft({ ...draft, short_status: e.target.value })
              }
            >
              <option value="">בחירת סטטוס</option>
              {draft.short_status &&
                !generalStatusOptions.some(
                  (option) => option === draft.short_status,
                ) && <option>{draft.short_status}</option>}
              <Options values={[...generalStatusOptions]} />
            </select>
          </Field>
          <Field label="לו״ז לגמר השלב · מילוי עצמאי">
            <input
              type="date"
              value={draft.stage_due_date}
              onChange={(e) =>
                setDraft({ ...draft, stage_due_date: e.target.value })
              }
            />
          </Field>
          <Field label="מצב משרדי">
            <select
              value={draft.condition}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  condition: e.target.value as OfficeProjectStatus["condition"],
                })
              }
            >
              <Options
                values={["לא סווג", "תקין", "דורש תשומת לב", "דורש טיפול"]}
              />
            </select>
          </Field>
          <Field label="הערות ללו״ז לגמר השלב · מילוי עצמאי" className="full">
            <textarea
              rows={2}
              maxLength={2000}
              value={draft.schedule_notes ?? ""}
              onChange={(e) =>
                setDraft({ ...draft, schedule_notes: e.target.value })
              }
            />
          </Field>
          <Field label="מקור ההיקף הכספי · בחירה מרשימה">
            <select
              value={draft.budget_source ?? ""}
              disabled={busy}
              onChange={(e) => {
                setFilePreview(undefined);
                setError("");
                setDraft({
                  ...draft,
                  budget_source:
                    (e.target.value as FinancialScopeSource) || undefined,
                });
              }}
            >
              <option value="">בחירת מקור</option>
              <Options values={financialScopeSources} />
            </select>
          </Field>
          <Field label="היקף כספי · נטו עלויות הקמה">
            {draft.budget_source === "אחר" ? (
              <input
                type="number"
                min="0"
                step="0.01"
                value={draft.budget ?? ""}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    budget:
                      e.target.value === "" ? null : Number(e.target.value),
                  })
                }
              />
            ) : (
              <input readOnly value={costMoney(financial.scope)} />
            )}
            <small className="muted">{financial.origin}</small>
          </Field>
          {draft.budget_source &&
            !["אחר", "טבלת עלויות"].includes(draft.budget_source) && (
              <div className="full office-source-upload">
                <label>
                  העלאת מקור {draft.budget_source} · XLSX / CSV
                  <input
                    type="file"
                    accept=".xlsx,.csv"
                    disabled={busy}
                    onChange={async (event) => {
                      const file = event.target.files?.[0];
                      if (!file) return;
                      const source = draft.budget_source!;
                      setBusy(true);
                      setError("");
                      try {
                        if (
                          !/\.(xlsx|csv)$/i.test(file.name) ||
                          file.size > 12_000_000
                        )
                          throw new Error("בחר קובץ XLSX או CSV עד 12 מגה.");
                        const amount = importFinancialScope(
                          new Uint8Array(await file.arrayBuffer()),
                          file.name,
                        );
                        setFilePreview({ source, amount, filename: file.name });
                      } catch (reason) {
                        setError(
                          reason instanceof Error
                            ? reason.message
                            : "לא ניתן לקרוא את המקור.",
                        );
                      } finally {
                        setBusy(false);
                        event.target.value = "";
                      }
                    }}
                  />
                </label>
                <small className="muted">
                  נדרש ריכוז עם שורת ״היקף כספי נטו״ וסכום הקמה לפני מע״מ. הנתון
                  והמקור נשמרים לאחר אישור; הקובץ המקורי אינו נשמר.
                </small>
                {draft.budget_source === "חוזה" &&
                  draft.financial_inputs?.["חוזה"] && (
                    <button
                      type="button"
                      onClick={() => {
                        const inputs = { ...draft.financial_inputs };
                        delete inputs["חוזה"];
                        setDraft({ ...draft, financial_inputs: inputs });
                      }}
                    >
                      חזרה לחוזה מטבלת עלויות הפרויקט
                    </button>
                  )}
              </div>
            )}
          {filePreview && (
            <div className="notice full" role="status">
              <p>
                {filePreview.filename} · {costMoney(filePreview.amount)} נטו
              </p>
              <p>
                יש לוודא שהסכום מתייחס להקמה בלבד ואינו כולל מע״מ, תכנון
                ויועצים.
              </p>
              <button
                type="button"
                onClick={() => {
                  setDraft({
                    ...draft,
                    financial_inputs: {
                      ...draft.financial_inputs,
                      [filePreview.source]: {
                        amount: filePreview.amount,
                        filename: filePreview.filename,
                        imported_at: new Date().toISOString(),
                      },
                    },
                  });
                  setFilePreview(undefined);
                }}
              >
                אישור סכום המקור
              </button>
              <button type="button" onClick={() => setFilePreview(undefined)}>
                ביטול הייבוא
              </button>
            </div>
          )}
          <Field label="הערות להיקף הכספי · מילוי עצמאי" className="full">
            <textarea
              maxLength={2000}
              rows={2}
              value={draft.budget_notes}
              onChange={(e) =>
                setDraft({ ...draft, budget_notes: e.target.value })
              }
            />
          </Field>
          <Field label="יתרה לביצוע · מחושבת אוטומטית">
            <input
              readOnly
              value={
                financial.execution
                  ? costMoney(financial.remaining)
                  : "לא רלוונטי לשלב זה"
              }
            />
            <small className="muted">
              היקף כספי פחות חשבון קבלן מצטבר נטו. את החשבון מגדירים בעלויות ←
              חשבונות קבלן.
            </small>
          </Field>
          {financial.unpriced && (
            <p className="notice full">
              בטבלת הפלוס מינוס קיימים סעיפים ללא מחיר. ההיקף כולל רק את הסכומים
              שהוזנו.
            </p>
          )}
        </>
      )}
      {scope === "detailed" && (
        <>
          <Field label="סטטוס מפורט · מילוי עצמאי" className="full">
            <textarea
              rows={7}
              maxLength={12000}
              value={draft.detailed_status}
              onChange={(e) =>
                setDraft({ ...draft, detailed_status: e.target.value })
              }
            />
          </Field>
          {[0, 1].map((index) => (
            <Field
              key={index}
              label={"בעיה / חסם " + (index + 1) + " · בתמצית"}
            >
              <textarea
                rows={3}
                maxLength={1000}
                value={blockers[index] ?? ""}
                onChange={(e) => setBlocker(index, e.target.value)}
              />
            </Field>
          ))}
          <Field label="פתרון מוצע · מילוי עצמאי" className="full">
            <textarea
              rows={4}
              maxLength={5000}
              value={draft.proposed_solution ?? ""}
              onChange={(e) =>
                setDraft({ ...draft, proposed_solution: e.target.value })
              }
            />
          </Field>
          {draft.manager_issue && (
            <div className="source-note full">
              <strong>נושא קודם לטיפול מנהל</strong>
              <p>{draft.manager_issue}</p>
            </div>
          )}
        </>
      )}
      {scope === "manager" && (
        <Field label="הערות מנהל · אדמין בלבד" className="full">
          <textarea
            readOnly={!admin}
            rows={6}
            maxLength={6000}
            value={draft.manager_notes}
            onChange={(e) =>
              setDraft({ ...draft, manager_notes: e.target.value })
            }
          />
        </Field>
      )}
      <p className="muted full">
        תאריך הבדיקה והעדכון האחרון מתעדכן אוטומטית בשמירה. שדות הסטטוס האחרים
        נשמרים ללא שינוי.
      </p>
      {error && (
        <p className="error full" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions full">
        <button
          type="submit"
          className="primary"
          disabled={busy || !!filePreview || (scope === "manager" && !admin)}
        >
          שמירה
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel}>
            ביטול
          </button>
        )}
      </div>
    </form>
  );
}
