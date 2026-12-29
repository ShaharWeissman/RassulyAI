import { managerComments } from "../../utils/managerComments";
import { useState } from "react";
import type {
  OfficeProjectStatus,
  Project,
  ProjectCost,
  FinancialScopeSource,
} from "../../types";
import { Field, Options } from "../ui";
import {
  financialScopeSources,
  officeFinancials,
  statusToday,
  statusResponses,
  defaultScheduleNotes,
  defaultBudgetNotes,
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
  const initial = officeFinancials(project, costs, value);
  const [draft, setDraft] = useState(() => ({
    ...value,
    ...(scope === "manager"
      ? { manager_comments: managerComments(value) }
      : {}),
    schedule_notes:
      value.schedule_notes ||
      (!value.status_version ? defaultScheduleNotes : ""),
    budget_notes:
      value.budget_notes || (!value.status_version ? defaultBudgetNotes : ""),
    update_owner: value.update_owner || "לא נדרש",
    ...(scope === "general"
      ? {
          budget: initial.scope,
          budget_source: initial.source,
          budget_mode: initial.linked ? ("source" as const) : value.budget_mode,
        }
      : {}),
  }));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [filePreview, setFilePreview] = useState<{
    source: FinancialScopeSource;
    amount: number;
    filename: string;
  }>();
  const financial = officeFinancials(project, costs, draft);
  const responses = statusResponses(draft);
  const updateResponse = (
    index: number,
    field: "problem" | "solution",
    text: string,
  ) => {
    const rows = [
      responses[0] ?? { problem: "", solution: "" },
      responses[1] ?? { problem: "", solution: "" },
    ];
    rows[index] = { ...rows[index], [field]: text };
    setDraft({ ...draft, blocker_responses: rows });
  };
  return (
    <form
      className="form-grid office-status-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (busy || filePreview || (scope === "manager" && !admin)) return;
        const next = {
          ...draft,
          ...(scope === "general" ? { budget: financial.scope } : {}),
          updated_at: statusToday(),
          status_version: 2 as const,
          manager_notes: admin ? draft.manager_notes : value.manager_notes,
        };
        if (scope === "detailed") {
          const rows = responses
            .map((row) => ({
              problem: row.problem.trim(),
              solution: row.solution.trim(),
            }))
            .filter((row) => row.problem || row.solution);
          if (rows.some((row) => !row.problem || !row.solution)) {
            setError(
              "לכל בעיה / חסם יש להזין פתרון תואם. אין לשמור פתרון ללא בעיה.",
            );
            return;
          }
          next.blocker_responses = rows;
          next.blockers = rows.map((row) => row.problem);
          next.major_issues = next.blockers.join("\n\n");
          if (
            !value.blocker_responses &&
            value.proposed_solution &&
            statusResponses(value).length !== 1
          )
            next.legacy_proposed_solution = value.proposed_solution;
          next.proposed_solution = rows
            .map((row, index) => String(index + 1) + ". " + row.solution)
            .join("\n\n");
        }
        if (scope === "manager" && admin) {
          next.manager_comments = (draft.manager_comments ?? [])
            .map((comment) => ({ ...comment, text: comment.text.trim() }))
            .filter((comment) => comment.text);
          next.manager_notes = next.manager_comments
            .map((comment) => comment.text)
            .join("\n\n");
        }
        onSave(next);
      }}
    >
      {scope === "general" && (
        <>
          <Field label="סטטוס כללי · מילוי עצמאי" className="full">
            <input
              required
              maxLength={300}
              value={draft.short_status}
              onChange={(event) =>
                setDraft({ ...draft, short_status: event.target.value })
              }
              placeholder="תמונת מצב תמציתית של הפרויקט"
            />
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
                  budget_mode:
                    e.target.value === "טבלת עלויות" ? "source" : "manual",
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
            <input
              type="number"
              min="0"
              step="0.01"
              readOnly={financial.linked}
              value={
                financial.linked
                  ? (financial.scope ?? "")
                  : (draft.budget ?? "")
              }
              onChange={(event) =>
                setDraft({
                  ...draft,
                  budget_mode: "manual",
                  budget:
                    event.target.value === ""
                      ? null
                      : Number(event.target.value),
                })
              }
            />
            <small className="muted">{financial.origin}</small>
          </Field>
          {draft.budget_source === "טבלת עלויות" && !financial.linked && (
            <button
              type="button"
              onClick={() => setDraft({ ...draft, budget_mode: "source" })}
            >
              קישור מחדש לטבלת עלויות
            </button>
          )}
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
                        const next = {
                          ...draft,
                          financial_inputs: inputs,
                          budget_mode: "source" as const,
                        };
                        setDraft({
                          ...next,
                          budget: officeFinancials(project, costs, next).scope,
                          budget_mode: "source",
                        });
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
                    budget: filePreview.amount,
                    budget_mode: "manual",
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
          <Field label="יתרה לביצוע · אופן קביעה">
            <select
              value={draft.remaining_mode ?? "automatic"}
              disabled={!financial.execution}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  remaining_mode: event.target.value as "automatic" | "manual",
                })
              }
            >
              <option value="automatic">חישוב אוטומטי</option>
              <option value="manual">מילוי עצמאי</option>
            </select>
          </Field>
          <Field label="יתרה לביצוע · פרויקטים בביצוע">
            {draft.remaining_mode === "manual" && financial.execution ? (
              <input
                type="number"
                step="0.01"
                value={draft.remaining_amount ?? ""}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    remaining_amount:
                      event.target.value === ""
                        ? null
                        : Number(event.target.value),
                  })
                }
              />
            ) : (
              <input
                readOnly
                value={
                  financial.execution
                    ? costMoney(financial.remaining)
                    : "לא רלוונטי לשלב זה"
                }
              />
            )}
            <small className="muted">
              {draft.remaining_mode === "manual"
                ? "מילוי עצמאי; אפשר לחזור לחישוב האוטומטי."
                : "היקף כספי פחות חשבון קבלן מצטבר נטו."}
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
          <Field label="הגורם הנדרש לעדכון · בחירה / מילוי" className="full">
            <input
              list="status-update-owner-options"
              maxLength={200}
              value={draft.update_owner}
              onChange={(event) =>
                setDraft({ ...draft, update_owner: event.target.value })
              }
              placeholder="לא נדרש או שם הגורם האחראי"
            />
            <datalist id="status-update-owner-options">
              <option value="לא נדרש" />
              <option value="מנהל הפרויקט" />
              <option value="מנהל המשרד" />
            </datalist>
          </Field>
          <p className="muted full">
            עד שני חסמים. לכל חסם יש להזין פתרון באותה שורה.
          </p>
          {[0, 1].map((index) => (
            <fieldset key={index} className="full office-response-editor">
              <legend>חסם ופתרון {index + 1}</legend>
              <Field label={"בעיה / חסם " + (index + 1) + " · בתמצית"}>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={responses[index]?.problem ?? ""}
                  onChange={(event) =>
                    updateResponse(index, "problem", event.target.value)
                  }
                />
              </Field>
              <Field label={"פתרון מוצע לחסם " + (index + 1)}>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={responses[index]?.solution ?? ""}
                  onChange={(event) =>
                    updateResponse(index, "solution", event.target.value)
                  }
                />
              </Field>
            </fieldset>
          ))}
          {(!value.blocker_responses &&
            value.proposed_solution &&
            statusResponses(value).length !== 1) ||
          value.legacy_proposed_solution ? (
            <div className="source-note full">
              <strong>פתרון קודם לשיוך לחסמים</strong>
              <p>{value.legacy_proposed_solution || value.proposed_solution}</p>
              <small>
                הנוסח הקודם נשמר; יש לשייך את הפתרונות לחסמים המתאימים בשורות
                שמעל.
              </small>
            </div>
          ) : null}
          {draft.manager_issue && (
            <div className="source-note full">
              <strong>נושא קודם לטיפול מנהל</strong>
              <p>{draft.manager_issue}</p>
            </div>
          )}
        </>
      )}
      {scope === "manager" && (
        <section className="full manager-comments-editor">
          <p className="muted">כל הערה נספרת בנפרד בכרטיס הפרויקט של העובד.</p>
          {(draft.manager_comments ?? []).map((comment, index) => (
            <div key={comment.id} className="manager-comment-edit">
              <Field label={"הערת מנהל " + (index + 1)}>
                <textarea
                  readOnly={!admin}
                  rows={3}
                  maxLength={6000}
                  value={comment.text}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      manager_comments: draft.manager_comments?.map((item) =>
                        item.id === comment.id
                          ? { ...item, text: event.target.value }
                          : item,
                      ),
                    })
                  }
                />
              </Field>
              <button
                type="button"
                disabled={!admin}
                onClick={() =>
                  setDraft({
                    ...draft,
                    manager_comments: draft.manager_comments?.filter(
                      (item) => item.id !== comment.id,
                    ),
                  })
                }
              >
                הסרת הערה
              </button>
            </div>
          ))}
          <button
            type="button"
            disabled={!admin || (draft.manager_comments?.length ?? 0) >= 100}
            onClick={() =>
              setDraft({
                ...draft,
                manager_comments: [
                  ...(draft.manager_comments ?? []),
                  {
                    id: crypto.randomUUID(),
                    text: "",
                    created_at: new Date().toISOString(),
                  },
                ],
              })
            }
          >
            הוספת הערה
          </button>
        </section>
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
