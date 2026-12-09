import { useState } from "react";
import { Field, Modal } from "../ui";
import type { ContractChecklistItem, Project } from "../../types";
const examples = [
  "בינוי וגמרים",
  "חשמל",
  "אינסטלציה",
  "מיזוג אוויר",
  "תקשורת",
  "גילוי אש ועשן",
];
export default function ContractChecklists({
  chapters,
  project,
  onSave,
  readOnly = false,
}: {
  chapters: string[];
  project: Project;
  onSave: (project: Project) => void;
  readOnly?: boolean;
}) {
  const names = chapters.length ? [...new Set(chapters)] : examples;
  const [editing, setEditing] = useState<{
    chapter: string;
    item: ContractChecklistItem;
  }>();
  const rowsFor = (chapter: string) =>
    project.contract_checklists?.[chapter] ??
    [1, 2].map((index) => ({
      id: chapter + "-example-" + index,
      title: "דוגמה " + index,
      note: "",
      done: false,
    }));
  const save = (chapter: string, item: ContractChecklistItem) => {
    if (readOnly) return;
    const rows = rowsFor(chapter);
    onSave({
      ...project,
      contract_checklists: {
        ...project.contract_checklists,
        [chapter]: rows.some((row) => row.id === item.id)
          ? rows.map((row) => (row.id === item.id ? item : row))
          : [...rows, item],
      },
    });
  };
  return (
    <section>
      <div className="section-heading">
        <div>
          <h2>רשימות תיוג לפי פרקי החוזה</h2>
          <p className="muted">
            עריכת הנחיות, הערות וסימון ביצוע לכל פרק. הרשימות נשמרות בפרויקט.
          </p>
        </div>
      </div>
      <div className="project-checklist-grid">
        {names.map((chapter) => {
          const rows = rowsFor(chapter);
          return (
            <article className="project-checklist-card" key={chapter}>
              <header>
                <h3>{chapter}</h3>
                <span className="subtle-label">
                  {rows.filter((row) => row.done).length} / {rows.length} בוצעו
                </span>
              </header>
              <ul>
                {rows.map((item) => (
                  <li
                    key={item.id}
                    className={item.done ? "checklist-done" : ""}
                  >
                    <label className="checklist-check">
                      <input
                        type="checkbox"
                        disabled={readOnly}
                        checked={item.done}
                        onChange={(event) =>
                          save(chapter, { ...item, done: event.target.checked })
                        }
                      />
                      <span>{item.title}</span>
                    </label>
                    <button
                      className="checklist-edit"
                      disabled={readOnly}
                      aria-label={"עריכת " + item.title}
                      onClick={() => setEditing({ chapter, item })}
                    >
                      עריכה והערה
                    </button>
                    {item.note && <p className="checklist-note">{item.note}</p>}
                    <small>{item.done ? "בוצע" : "לא בוצע"}</small>
                  </li>
                ))}
              </ul>
              <button
                disabled={readOnly}
                className="checklist-add"
                onClick={() =>
                  setEditing({
                    chapter,
                    item: {
                      id: crypto.randomUUID(),
                      title: "",
                      note: "",
                      done: false,
                    },
                  })
                }
              >
                הוספת הנחיה
              </button>
            </article>
          );
        })}
      </div>
      {editing && (
        <Modal
          title={"עריכת הנחיה · " + editing.chapter}
          onClose={() => setEditing(undefined)}
        >
          <form
            className="form-grid"
            onSubmit={(event) => {
              event.preventDefault();
              save(editing.chapter, editing.item);
              setEditing(undefined);
            }}
          >
            <Field label="הנחיה" className="full">
              <textarea
                required
                maxLength={1000}
                rows={3}
                value={editing.item.title}
                onChange={(event) =>
                  setEditing({
                    ...editing,
                    item: { ...editing.item, title: event.target.value },
                  })
                }
              />
            </Field>
            <Field label="הערה" className="full">
              <textarea
                rows={3}
                maxLength={2000}
                value={editing.item.note}
                onChange={(event) =>
                  setEditing({
                    ...editing,
                    item: { ...editing.item, note: event.target.value },
                  })
                }
              />
            </Field>
            <div className="form-actions full">
              <button
                className="primary"
                disabled={readOnly || !editing.item.title.trim()}
              >
                שמירת הנחיה
              </button>
              <button type="button" onClick={() => setEditing(undefined)}>
                ביטול
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
