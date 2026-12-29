import { useState } from "react";
import type { RequirementTask, TaskStatus } from "../../types";
import { Badge, Empty, Field, Modal, Options } from "../ui";
import "../../styles/organization-tasks.css";
const statuses = ["פתוח", "בטיפול", "הושלם"] as const;
const statusLabel = (status: TaskStatus) =>
  status === "הושלם" ? "בוצע" : status;
const taskGroup = (status: TaskStatus) =>
  status === "באיחור" ? "בטיפול" : status;
const statusOptions = statuses.map((status) => (
  <option key={status} value={status}>
    {statusLabel(status)}
  </option>
));
export default function Tasks({
  projectId,
  assignee,
  isAdmin,
  tasks,
  onSave,
  managerTasks,
  onManagerTasksSave,
  readOnly = false,
}: {
  readOnly?: boolean;
  projectId: string;
  assignee: string;
  isAdmin: boolean;
  tasks: RequirementTask[];
  onSave: (t: RequirementTask) => void;
  managerTasks: string;
  onManagerTasksSave?: (value: string) => void;
}) {
  const [choosing, setChoosing] = useState(false);
  const [task, setTask] = useState<RequirementTask>();
  const editable = tasks.filter((t) =>
    isAdmin ? t.origin === "manager" : t.origin !== "manager",
  );
  const [adding, setAdding] = useState(false);
  function closeTask() {
    setAdding(false);
    setTask(undefined);
  }
  const [editing, setEditing] = useState(false);
  const [managerDraft, setManagerDraft] = useState(managerTasks);
  const taskSections = [
    {
      title: "משימות מנהל",
      tasks: tasks.filter((task) => task.origin === "manager"),
    },
    {
      title: isAdmin ? "משימות אישיות בפרויקט" : "המשימות שלי",
      tasks: tasks.filter((task) => task.origin !== "manager"),
    },
  ];
  return (
    <>
      <section className="panel padded manager-tasks-panel">
        <div className="section-heading">
          <h2>הנחיות מנהל לפרויקט</h2>
          {onManagerTasksSave && (
            <button disabled={readOnly} onClick={() => setEditing(!editing)}>
              {editing ? "סיום עריכה" : "עריכה"}
            </button>
          )}
        </div>
        {onManagerTasksSave ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onManagerTasksSave(managerDraft);
            }}
          >
            <Field label="משימות והנחיות מנהל לפרויקט">
              <textarea
                rows={4}
                value={managerDraft}
                readOnly={!editing}
                onChange={(e) => setManagerDraft(e.target.value)}
                placeholder="כתיבת משימות מנהל, הנחיות ונושאים למעקב"
              />
            </Field>
            <div className="form-actions">
              <button
                className="primary"
                type="submit"
                disabled={!editing || readOnly}
              >
                שמירת משימות מנהל
              </button>
            </div>
          </form>
        ) : (
          <p className="preserve-whitespace">
            {managerTasks || "אין הנחיות לפרויקט."}
          </p>
        )}
      </section>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>משימות פרויקט</h2>
            <p className="muted">אחריות, תאריכי יעד ומעקב ביצוע</p>
          </div>
          <div className="inline-actions">
            <button
              disabled={readOnly || !editable.length}
              onClick={() => setChoosing(true)}
            >
              עריכה
            </button>
            <button
              className="primary"
              disabled={readOnly}
              onClick={() => setAdding(true)}
            >
              {isAdmin ? "הקצאת משימת מנהל" : "הוספת משימה לעצמי"}
            </button>
          </div>
        </div>
        {taskSections.map(({ title, tasks: sectionTasks }) => (
          <section className="project-task-section" key={title}>
            <h3>{title}</h3>
            <div className="organization-task-columns project-task-board">
              {statuses.map((status) => {
                const matching = sectionTasks.filter(
                  (task) => taskGroup(task.status) === status,
                );
                return (
                  <section key={status} className="organization-task-column">
                    <h4>
                      {statusLabel(status)} <small>{matching.length}</small>
                    </h4>
                    {!matching.length && <Empty text="אין משימות" />}
                    {matching.map((task) => (
                      <article key={task.id} className="organization-task-card">
                        <strong>{task.title}</strong>
                        <span
                          className={`project-task-origin ${task.origin === "manager" ? "manager" : "personal"}`}
                        >
                          {task.origin === "manager"
                            ? "משימת מנהל"
                            : task.origin === "personal"
                              ? "משימה אישית"
                              : "משימת פרויקט"}
                        </span>
                        <p className="muted">אחראי: {task.assignee}</p>
                        {task.due_date && (
                          <p className="muted">
                            תאריך יעד: <bdi>{task.due_date}</bdi>
                          </p>
                        )}
                        <Badge>{task.priority}</Badge>
                        {task.status === "באיחור" && <Badge>באיחור</Badge>}
                        {task.note && (
                          <p className="preserve-whitespace">{task.note}</p>
                        )}
                        <select
                          disabled={readOnly}
                          className="table-select"
                          aria-label={`סטטוס ${task.title}`}
                          value={taskGroup(task.status)}
                          onChange={(e) =>
                            onSave({
                              ...task,
                              status: e.target.value as TaskStatus,
                            })
                          }
                        >
                          {statusOptions}
                        </select>
                      </article>
                    ))}
                  </section>
                );
              })}
            </div>
          </section>
        ))}
      </section>
      {choosing && (
        <Modal title="בחירת משימה לעריכה" onClose={() => setChoosing(false)}>
          {editable.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setTask(t);
                setChoosing(false);
                setAdding(true);
              }}
            >
              {t.title} · {t.due_date}
            </button>
          ))}
        </Modal>
      )}
      {adding && (
        <Modal
          title={
            task
              ? "עריכת משימה"
              : isAdmin
                ? "משימת מנהל חדשה"
                : "משימה אישית חדשה"
          }
          onClose={closeTask}
        >
          <form
            className="form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              onSave({
                ...task,
                id: task?.id ?? crypto.randomUUID(),
                project_id: projectId,
                title: String(f.get("title")),
                assignee: task?.assignee ?? assignee,
                origin: task ? task.origin : isAdmin ? "manager" : "personal",
                priority: f.get("priority") as RequirementTask["priority"],
                due_date: String(f.get("due")),
                status: f.get("status") as TaskStatus,
                note: String(f.get("note")),
              });
              closeTask();
            }}
          >
            <Field label="משימה" className="full">
              <input required name="title" defaultValue={task?.title} />
            </Field>
            <Field label="אחראי">
              <input value={task?.assignee ?? assignee} readOnly />
            </Field>
            <Field label="עדיפות">
              <select name="priority" defaultValue={task?.priority}>
                <Options values={["רגילה", "גבוהה", "נמוכה"]} />
              </select>
            </Field>
            <Field label="תאריך יעד">
              <input
                required
                name="due"
                defaultValue={task?.due_date}
                type="date"
              />
            </Field>
            <Field label="סטטוס">
              <select name="status" defaultValue={task?.status}>
                {task?.status === "באיחור" && <option>באיחור</option>}
                {statusOptions}
              </select>
            </Field>
            <Field label="הערה" className="full">
              <input name="note" defaultValue={task?.note} />
            </Field>
            <div className="form-actions full">
              <button className="primary">שמירת משימה</button>
              <button type="button" onClick={closeTask}>
                ביטול
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
