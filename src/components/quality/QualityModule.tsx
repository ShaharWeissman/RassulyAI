import ModuleTabs from "../ui/ModuleTabs";
import CreateSkillAction from "../ui/CreateSkillAction";
import FileSkillAction from "../ui/FileSkillAction";
import ContractChecklists from "./ContractChecklists";
import { useRef, useState } from "react";
import type { Project, QualityChecklist } from "../../types";
import { Field, Icon, Modal, Table } from "../ui";
import ProjectQuality from "./ProjectQuality";
import { importQualityChecklist } from "../../utils/importQualityChecklist";
import { downloadExcel, workbookBytes } from "../../utils/excel";

const qualityTabs = [
  { id: "checklist", label: "טבלת בקרה מקדימה" },
  { id: "contract", label: "רשימות תיוג" },
  { id: "inspections", label: "סיורי פיקוח ודוחות" },
] as const;
const statuses = ["לא הוגש", "בבדיקה", "הוגש"] as const;
export default function QualityModule({
  project,
  workspaceId,
  chapters = [],
  onSave,
  readOnly = false,
}: {
  readOnly?: boolean;
  project: Project;
  workspaceId: string;
  chapters?: string[];
  onSave: (project: Project) => void;
}) {
  const [tab, setTab] = useState<"checklist" | "contract" | "inspections">(
    "checklist",
  );
  const [editing, setEditing] = useState(false);
  const [filter, setFilter] = useState("");
  const [query, setQuery] = useState("");
  const [preview, setPreview] = useState<QualityChecklist>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const checklistInput = useRef<HTMLInputElement>(null);
  const hasChecklist = !!project.quality_checklist;
  const checklist: QualityChecklist = project.quality_checklist ?? {
    filename: "",
    sheet: "",
    columns: [
      "מס סידורי",
      "פרק",
      "מספר סעיף",
      "תאור הסעיף",
      "פעולות נדרשות לאישור",
      "בטיפול של",
      "שם הספק",
      "הגשה",
      "הערות",
    ],
    rows: [],
  };
  const update = (
    id: string,
    patch: Partial<QualityChecklist["rows"][number]>,
  ) => {
    if (readOnly) return;
    if (checklist)
      onSave({
        ...project,
        quality_checklist: {
          ...checklist,
          rows: checklist.rows.map((row) =>
            row.id === id ? { ...row, ...patch } : row,
          ),
        },
      });
  };
  return (
    <>
      <ModuleTabs
        items={qualityTabs}
        value={tab}
        onChange={setTab}
        label="לשוניות איכות"
        prefix="project-quality"
      />
      <div
        id={"project-quality-panel-" + tab}
        role="tabpanel"
        aria-labelledby={"project-quality-tab-" + tab}
      >
        {tab !== "checklist" && (
          <div className="project-tab-toolbar">
            <h3>{qualityTabs.find((item) => item.id === tab)!.label}</h3>
            <div className="inline-actions">
              <FileSkillAction
                uploadOnly
                disabled={readOnly}
                accept={
                  tab === "inspections"
                    ? ".jpg,.jpeg,.png,.webp,.pdf"
                    : ".xlsx,.xls,.csv,.pdf,.docx"
                }
                context={
                  "איכות · " +
                  qualityTabs.find((item) => item.id === tab)!.label
                }
              />
              <CreateSkillAction
                context={
                  "איכות · " +
                  qualityTabs.find((item) => item.id === tab)!.label
                }
                projectName={project.name}
                scope={project.id + "-quality-" + tab}
              />
            </div>
          </div>
        )}
        {tab === "inspections" ? (
          <ProjectQuality
            project={project}
            workspaceId={workspaceId}
            readOnly={readOnly}
            onSave={(quality_reports) =>
              onSave({ ...project, quality_reports })
            }
          />
        ) : tab === "contract" ? (
          <ContractChecklists
            chapters={chapters}
            project={project}
            onSave={onSave}
            readOnly={readOnly}
          />
        ) : (
          <>
            <section className="panel padded">
              <div className="section-heading">
                <div>
                  <h2>בקרת חומרים וציוד לבקרה מקדימה</h2>
                  <p className="muted">
                    {checklist.filename || "טרם יובאה טבלת בקרה"}
                  </p>
                </div>
                <button
                  disabled={readOnly || !hasChecklist}
                  onClick={() => setEditing(!editing)}
                >
                  {editing ? "סיום עריכה" : "עריכה"}
                </button>
                <CreateSkillAction
                  context="איכות · טבלת בקרה מקדימה"
                  projectName={project.name}
                  scope={project.id + "-quality-checklist"}
                />
                <>
                  <button
                    type="button"
                    disabled={busy || readOnly}
                    onClick={() => checklistInput.current?.click()}
                  >
                    <Icon name="file" size={16} /> העלאת קובץ
                  </button>
                  <input
                    ref={checklistInput}
                    hidden
                    type="file"
                    accept=".xlsx"
                    disabled={busy || readOnly}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setError("");
                      setBusy(true);
                      try {
                        if (!/\.xlsx$/i.test(file.name))
                          throw new Error("בחר קובץ XLSX.");
                        setPreview(
                          importQualityChecklist(
                            new Uint8Array(await file.arrayBuffer()),
                            file.name,
                          ),
                        );
                      } catch (reason) {
                        setError(
                          reason instanceof Error
                            ? reason.message
                            : "הייבוא נכשל.",
                        );
                      } finally {
                        setBusy(false);
                        e.target.value = "";
                      }
                    }}
                  />
                </>
                {checklist && (
                  <button
                    disabled={!hasChecklist}
                    onClick={() =>
                      downloadExcel(
                        workbookBytes([
                          {
                            name: "בקרה מקדימה",
                            headerRow: 1,
                            widths: checklist.columns
                              .map(() => 25)
                              .concat(20, 35),
                            rows: [
                              checklist.columns.concat(
                                "סטטוס מעקב",
                                "הערות מעקב",
                              ),
                              ...checklist.rows.map((row) =>
                                row.values.concat(row.status, row.note),
                              ),
                            ].map((row) => row.map((value) => ({ value }))),
                          },
                        ]),
                        `בקרה-${project.name}`,
                      )
                    }
                  >
                    ייצוא לאקסל
                  </button>
                )}
              </div>
              {busy && <p role="status">קורא את טבלת הבקרה…</p>}
              {error && (
                <p role="alert" className="error">
                  {error}
                </p>
              )}
              {checklist && (
                <>
                  <div className="cost-summary">
                    {statuses.map((status) => (
                      <div key={status}>
                        <span className="muted">{status}</span>
                        <strong>
                          {
                            checklist.rows.filter(
                              (row) => row.status === status,
                            ).length
                          }
                        </strong>
                      </div>
                    ))}
                  </div>
                  <div className="inline-actions">
                    <Field label="חיפוש סעיף / ספק / אחראי">
                      <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                    </Field>
                    <Field label="סטטוס מעקב">
                      <select
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                      >
                        <option value="">הכול</option>
                        {statuses.map((status) => (
                          <option key={status}>{status}</option>
                        ))}
                      </select>
                    </Field>
                  </div>
                </>
              )}
            </section>
            {checklist && (
              <section className="panel quality-checklist-table">
                <Table
                  caption="טבלת בקרה מקדימה"
                  headers={checklist.columns.concat("סטטוס מעקב", "הערות מעקב")}
                >
                  {checklist.rows
                    .filter(
                      (row) =>
                        (!filter || row.status === filter) &&
                        row.values
                          .concat(row.note)
                          .join(" ")
                          .toLowerCase()
                          .includes(query.trim().toLowerCase()),
                    )
                    .map((row) => (
                      <tr key={row.id}>
                        {row.values.map((value, i) => (
                          <td key={i}>{value || "—"}</td>
                        ))}
                        <td>
                          <select
                            disabled={readOnly || !editing}
                            aria-label={`סטטוס סעיף ${row.values[0]}`}
                            value={row.status}
                            onChange={(e) =>
                              update(row.id, {
                                status: e.target.value as typeof row.status,
                              })
                            }
                          >
                            {statuses.map((status) => (
                              <option key={status}>{status}</option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <input
                            disabled={readOnly || !editing}
                            aria-label={`הערת מעקב סעיף ${row.values[0]}`}
                            value={row.note}
                            maxLength={1000}
                            onChange={(e) =>
                              update(row.id, { note: e.target.value })
                            }
                          />
                        </td>
                      </tr>
                    ))}
                  {!checklist.rows.length && (
                    <tr>
                      <td colSpan={checklist.columns.length + 2}>
                        טרם הוזנה טבלת בקרה. ניתן לייבא קובץ בקרה מקדימה
                        לפרויקט.
                      </td>
                    </tr>
                  )}
                </Table>
                <p className="muted padded">
                  עמודת ההגשה המקורית נשמרת מהקובץ. סטטוס המעקב ניתן לעדכון
                  בנפרד; ״הוגש״ אינו אישור החומר.
                </p>
              </section>
            )}
            {preview && (
              <Modal
                title="אישור יבוא בקרה מקדימה"
                onClose={() => setPreview(undefined)}
              >
                <p>{preview.filename}</p>
                <p>
                  {preview.rows.length} סעיפים · גיליון {preview.sheet}
                </p>
                <p>
                  הייבוא יחליף את טבלת הבקרה והערות המעקב בפרויקט {project.name}
                  . סיורי הפיקוח יישמרו.
                </p>
                <div className="form-actions">
                  <button
                    className="primary"
                    disabled={readOnly}
                    onClick={() => {
                      onSave({ ...project, quality_checklist: preview });
                      setPreview(undefined);
                    }}
                  >
                    ייבוא ושמירה בפרויקט
                  </button>
                  <button onClick={() => setPreview(undefined)}>ביטול</button>
                </div>
              </Modal>
            )}
          </>
        )}
      </div>
    </>
  );
}
