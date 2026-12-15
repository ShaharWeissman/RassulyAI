import { useState } from "react";
import type { Project, QualityReport } from "../../types";
import { Field, Modal } from "../ui";
import { cloudClient } from "../../data/cloudWorkspace";
import { preparePhoto } from "./photos";
import { printQualityReport, reportText } from "./report";
import "../../styles/quality.css";

function blankReport(): QualityReport {
  return {
    id: crypto.randomUUID(),
    date: new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Jerusalem",
    }).format(new Date()),
    location: "",
    contractor: "",
    responsibility: "unknown",
    context: "",
    instruction: "",
    photos: [],
    findings: [],
    actions: [],
  };
}
export default function ProjectQuality({
  project,
  workspaceId,
  onSave,
  readOnly = false,
}: {
  readOnly?: boolean;
  project: Project;
  workspaceId: string;
  onSave: (reports: QualityReport[]) => void;
}) {
  const [draft, setDraft] = useState<QualityReport>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(false);
  const reports = project.quality_reports ?? [];
  const update = (patch: Partial<QualityReport>) =>
    setDraft((value) => (value ? { ...value, ...patch } : value));
  async function upload(files: FileList | null) {
    if (!draft || !files || busy) return;
    setError("");
    if (draft.photos.length + files.length > 6) {
      setError("אפשר לצרף עד 6 תמונות לדוח.");
      return;
    }
    setBusy(true);
    try {
      const photos = await Promise.all(Array.from(files, preparePhoto));
      update({ photos: [...draft.photos, ...photos] });
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "טעינת התמונות נכשלה.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function analyze() {
    if (!draft || busy) return;
    if (!cloudClient) {
      setError("ניתוח AI זמין בחיבור לשרת. אפשר להזין ממצאים ופעולות ידנית.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { data, error: failure } = await cloudClient.functions.invoke(
        "inspect-site",
        {
          headers: {
            "x-project-id": project.id,
            "x-workspace-id": workspaceId,
          },
          body: {
            context: draft.context,
            photos: draft.photos.map(({ data }) => data),
          },
        },
      );
      if (
        failure ||
        !data ||
        !Array.isArray(data.findings) ||
        !Array.isArray(data.actions)
      )
        throw new Error();
      const findings: QualityReport["findings"] = data.findings
        .filter(
          (item: { text?: unknown; photo?: unknown }) =>
            typeof item.text === "string" &&
            Number.isInteger(item.photo) &&
            Number(item.photo) >= 1 &&
            Number(item.photo) <= draft.photos.length,
        )
        .slice(0, 10)
        .map((item: { text: string; photo: number; safety: boolean }) => ({
          id: crypto.randomUUID(),
          text: item.text.slice(0, 500),
          photoId: draft.photos[item.photo - 1].id,
          safety: item.safety === true,
          selected: false,
        }));
      const actions = data.actions
        .filter((text: unknown) => typeof text === "string")
        .slice(0, 10)
        .map((text: string) => ({
          id: crypto.randomUUID(),
          text: text.slice(0, 500),
          selected: false,
        }));
      update({
        findings: [...draft.findings, ...findings],
        actions: [...draft.actions, ...actions],
      });
    } catch {
      setError(
        "ניתוח התמונות נכשל. יש לוודא שפונקציית inspect-site ומפתח ה־AI הוגדרו בשרת. אפשר להמשיך ידנית.",
      );
    } finally {
      setBusy(false);
    }
  }
  function save() {
    if (!draft || busy) return;
    const next = reports.some((item) => item.id === draft.id)
      ? reports.map((item) => (item.id === draft.id ? draft : item))
      : [...reports, draft];
    // Existing workspace persistence accepts up to 5 MB including other modules.
    if (
      new TextEncoder().encode(
        JSON.stringify({ ...project, quality_reports: next }),
      ).length > 2500000
    ) {
      setError(
        "תמונות הדוחות הגיעו למגבלת האחסון לפרויקט. יש לצמצם תמונות לפני שמירה.",
      );
      return;
    }
    onSave(next);
    setDraft(undefined);
  }
  return (
    <div className="quality-module" aria-busy={busy}>
      <div className="section-heading" inert={busy}>
        <div>
          <h2>איכות · סיורי פיקוח</h2>
          <p className="muted">תמונות מהשטח, ממצאים ופעולות לבדיקת המפקח</p>
        </div>
        <button
          className="primary"
          disabled={readOnly}
          onClick={() => {
            setDraft(blankReport());
            setError("");
          }}
        >
          סיור חדש
        </button>
      </div>
      {!draft && !reports.length && (
        <section className="panel padded">
          <p>צור סיור, צלם או העלה תמונות ובחר את הממצאים לדוח.</p>
        </section>
      )}
      {!draft &&
        reports.map((report) => (
          <section className="panel padded" key={report.id}>
            <div className="section-heading">
              <strong>
                סיור {report.date} · {report.location || project.name}
              </strong>
              <button
                onClick={() => {
                  setDraft(structuredClone(report));
                  setError("");
                }}
              >
                {readOnly ? "צפייה" : "עריכה"}
              </button>
            </div>
            <span className="muted">
              {report.photos.length} תמונות ·{" "}
              {report.findings.filter((item) => item.selected).length} ממצאים
              נבחרים
            </span>
          </section>
        ))}
      {draft && (
        <>
          <fieldset className="quality-readonly-fields" disabled={readOnly}>
            <section className="panel padded form-grid">
              <Field label="פרויקט">
                <input value={project.name} readOnly />
              </Field>
              <Field label="תאריך סיור">
                <input
                  type="date"
                  value={draft.date}
                  onChange={(e) => update({ date: e.target.value })}
                />
              </Field>
              <Field label="מיקום">
                <input
                  value={draft.location}
                  onChange={(e) => update({ location: e.target.value })}
                />
              </Field>
              <Field label="קבלן / גורם מטפל">
                <input
                  list="quality-contractors"
                  value={draft.contractor}
                  onChange={(e) => update({ contractor: e.target.value })}
                />
                <datalist id="quality-contractors">
                  {[
                    ...new Set(
                      reports.map((r) => r.contractor).filter(Boolean),
                    ),
                  ].map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </datalist>
              </Field>
              <Field label="אחריות">
                <select
                  value={draft.responsibility}
                  onChange={(e) =>
                    update({
                      responsibility: e.target
                        .value as QualityReport["responsibility"],
                    })
                  }
                >
                  <option value="unknown">לא ידועה</option>
                  <option value="contractor">הקבלן המבצע</option>
                  <option value="other">גורם אחר</option>
                </select>
              </Field>
              <Field label="תיאור האירוע" className="full">
                <textarea
                  rows={2}
                  maxLength={3000}
                  value={draft.context}
                  onChange={(e) => update({ context: e.target.value })}
                />
              </Field>
            </section>
            <section className="panel padded">
              <div className="section-heading">
                <h3>תמונות מהשטח</h3>
                <div className="inline-actions">
                  <label className="quality-file-button">
                    העלאת תמונות
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      disabled={busy}
                      onChange={(e) => {
                        void upload(e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  <label className="quality-file-button">
                    צילום תמונה
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      disabled={busy}
                      onChange={(e) => {
                        void upload(e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
              </div>
              <div className="quality-photos">
                {draft.photos.map((photo, index) => (
                  <figure key={photo.id}>
                    <img src={photo.data} alt={`תמונה ${index + 1}`} />
                    <figcaption>תמונה {index + 1}</figcaption>
                    <button
                      disabled={busy}
                      onClick={() =>
                        update({
                          photos: draft.photos.filter((p) => p.id !== photo.id),
                          findings: draft.findings.map((finding) =>
                            finding.photoId === photo.id
                              ? { ...finding, photoId: "", selected: false }
                              : finding,
                          ),
                        })
                      }
                    >
                      הסרה
                    </button>
                  </figure>
                ))}
              </div>
              <button
                disabled={busy || !draft.photos.length}
                onClick={() => void analyze()}
              >
                ניתוח תמונות באמצעות AI
              </button>
              <p className="muted">
                הניתוח יוצר הצעות לבחירה ולעריכה לפני ההפקה.
              </p>
            </section>
            <section className="panel padded">
              <h3>ממצאים לבחירת המפקח</h3>
              {draft.findings.map((item) => (
                <div className="quality-finding" key={item.id}>
                  <input
                    aria-label="הכללת ממצא בדוח"
                    type="checkbox"
                    checked={item.selected}
                    onChange={(e) =>
                      update({
                        findings: draft.findings.map((f) =>
                          f.id === item.id
                            ? { ...f, selected: e.target.checked }
                            : f,
                        ),
                      })
                    }
                  />
                  <input
                    aria-label="ממצא"
                    maxLength={500}
                    value={item.text}
                    onChange={(e) =>
                      update({
                        findings: draft.findings.map((f) =>
                          f.id === item.id ? { ...f, text: e.target.value } : f,
                        ),
                      })
                    }
                  />
                  <select
                    aria-label="תמונה קשורה"
                    value={item.photoId}
                    onChange={(e) =>
                      update({
                        findings: draft.findings.map((f) =>
                          f.id === item.id
                            ? { ...f, photoId: e.target.value }
                            : f,
                        ),
                      })
                    }
                  >
                    <option value="">ללא תמונה</option>
                    {draft.photos.map((photo, index) => (
                      <option key={photo.id} value={photo.id}>
                        תמונה {index + 1}
                      </option>
                    ))}
                  </select>
                  <label>
                    <input
                      type="checkbox"
                      checked={item.safety}
                      onChange={(e) =>
                        update({
                          findings: draft.findings.map((f) =>
                            f.id === item.id
                              ? { ...f, safety: e.target.checked }
                              : f,
                          ),
                        })
                      }
                    />{" "}
                    בטיחות
                  </label>
                </div>
              ))}
              <button
                onClick={() =>
                  update({
                    findings: [
                      ...draft.findings,
                      {
                        id: crypto.randomUUID(),
                        text: "",
                        photoId: "",
                        safety: false,
                        selected: true,
                      },
                    ],
                  })
                }
              >
                הוספת ממצא
              </button>
            </section>
            <section className="panel padded">
              <h3>פעולות נדרשות</h3>
              {draft.actions.map((item) => (
                <div className="quality-finding" key={item.id}>
                  <input
                    aria-label="הכללת פעולה בדוח"
                    type="checkbox"
                    checked={item.selected}
                    onChange={(e) =>
                      update({
                        actions: draft.actions.map((a) =>
                          a.id === item.id
                            ? { ...a, selected: e.target.checked }
                            : a,
                        ),
                      })
                    }
                  />
                  <input
                    aria-label="פעולה נדרשת"
                    maxLength={500}
                    value={item.text}
                    onChange={(e) =>
                      update({
                        actions: draft.actions.map((a) =>
                          a.id === item.id ? { ...a, text: e.target.value } : a,
                        ),
                      })
                    }
                  />
                </div>
              ))}
              <button
                onClick={() =>
                  update({
                    actions: [
                      ...draft.actions,
                      { id: crypto.randomUUID(), text: "", selected: true },
                    ],
                  })
                }
              >
                הוספת פעולה
              </button>
              <Field label="דרישת המפקח">
                <textarea
                  rows={3}
                  maxLength={3000}
                  value={draft.instruction}
                  onChange={(e) => update({ instruction: e.target.value })}
                />
              </Field>
            </section>
          </fieldset>
          {error && (
            <p className="notice" role="alert">
              {error}
            </p>
          )}
          {busy && <p role="status">מעבד תמונות…</p>}
          <div className="inline-actions">
            <button
              className="primary"
              disabled={busy || readOnly}
              onClick={save}
            >
              שמירת סיור
            </button>
            <button
              disabled={
                busy ||
                !draft.findings.some(
                  (item) => item.selected && item.text.trim(),
                )
              }
              onClick={() => setPreview(true)}
            >
              תצוגה מקדימה לדוח
            </button>
            <button
              disabled={busy}
              onClick={() => {
                setDraft(undefined);
                setError("");
              }}
            >
              חזרה לדוחות
            </button>
          </div>
          {preview && (
            <Modal
              title="דוח ליקוי · בדיקת המפקח"
              onClose={() => setPreview(false)}
            >
              <pre className="quality-report-text">
                {reportText(project, draft)}
              </pre>
              <div className="quality-photos">
                {draft.photos.map((photo, index) => (
                  <figure key={photo.id}>
                    <img src={photo.data} alt={`תמונה ${index + 1}`} />
                    <figcaption>תמונה {index + 1}</figcaption>
                  </figure>
                ))}
              </div>
              <div className="inline-actions">
                <button onClick={() => printQualityReport(project, draft)}>
                  הדפסה / שמירה כ־PDF
                </button>
                <button onClick={() => setPreview(false)}>חזרה לעריכה</button>
              </div>
            </Modal>
          )}
        </>
      )}
    </div>
  );
}
