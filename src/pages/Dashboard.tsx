import {
  managerCommentCount,
  managerCommentLabel,
} from "../utils/managerComments";
import type { AppData } from "../types";
import { Badge, Icon } from "../components/ui";
import ExportProjectsButton from "../components/ui/ExportProjectsButton";
export default function Dashboard({
  data,
  onOpen,
  onNavigate,
  workerName,
}: {
  data: AppData;
  onOpen: (id: string, module?: string) => void;
  onNavigate: (page: string) => void;
  workerName: string;
}) {
  const openTasks = data.requirements_tasks.filter((t) => t.status !== "הושלם");
  const attention = data.office_project_status.filter((s) =>
    ["דורש טיפול", "דורש תשומת לב"].includes(s.condition),
  );
  const clients = new Map<string, number>();
  for (const project of data.projects) {
    const client = project.client.trim() || "מזמין לא צוין";
    clients.set(client, (clients.get(client) ?? 0) + 1);
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">סביבת העבודה שלי</span>
          <h1>שלום, {workerName.split(" ")[0]}</h1>
          <p className="muted">הפרויקטים שלי</p>
        </div>
        <button
          className="primary"
          onClick={() => onNavigate("company-projects")}
        >
          עבור לכלל הפרויקטים בחברה
        </button>
      </div>
      <div className="metrics">
        <div>
          <span className="metric-icon">
            <Icon name="building" />
          </span>
          <span>
            <small>סה״כ פרויקטים בטיפולי</small>
            <strong>{data.projects.length.toString().padStart(2, "0")}</strong>
          </span>
        </div>
        <div>
          <span className="metric-icon">
            <Icon name="status" />
          </span>
          <span>
            <small>משימות פתוחות</small>
            <strong>{openTasks.length.toString().padStart(2, "0")}</strong>
          </span>
        </div>
        <div>
          <span className="metric-icon">
            <Icon name="clock" />
          </span>
          <span>
            <small>דורשים תשומת לב</small>
            <strong>{attention.length.toString().padStart(2, "0")}</strong>
          </span>
        </div>
      </div>
      <section className="panel padded">
        <h2>פרויקטים לפי מזמין</h2>
        {clients.size ? (
          <dl className="shortcut-grid project-client-counts">
            {[...clients]
              .sort(([a], [b]) => a.localeCompare(b, "he"))
              .map(([name, count]) => (
                <div className="shortcut" key={name}>
                  <dt>{name}</dt>
                  <dd>
                    <strong>{count}</strong>
                  </dd>
                </div>
              ))}
          </dl>
        ) : (
          <p className="muted">אפשר לבחור פרויקטים מרשימת החברה.</p>
        )}
      </section>
      <section className="projects-section">
        <div className="section-heading">
          <div>
            <h2>
              הפרויקטים שלי{" "}
              <span className="count">{data.projects.length}</span>
            </h2>
            <p className="muted">בחירת פרויקט תפתח את סביבת העבודה שלו.</p>
          </div>
          <div className="inline-actions">
            <ExportProjectsButton data={data} />
            <span className="subtle-label">משויך אליי</span>
          </div>
        </div>
        <div className="project-grid">
          {data.projects.map((p) => {
            const office = data.office_project_status.find(
              (s) => s.project_id === p.id,
            );
            const condition = office?.condition ?? "לא סווג";
            const comments = managerCommentCount(office);
            return (
              <article
                className={
                  "project-card" + (comments ? " has-manager-comments" : "")
                }
                key={p.id}
              >
                {comments > 0 && (
                  <button
                    className="manager-note-indicator"
                    onClick={() => onOpen(p.id, "office")}
                    aria-label={managerCommentLabel(comments) + " · " + p.name}
                  >
                    <span className="manager-note-sparkle" aria-hidden="true">
                      ✦
                    </span>
                    {managerCommentLabel(comments)}
                  </button>
                )}
                <button
                  className="project-card-main"
                  onClick={() => onOpen(p.id)}
                >
                  <div className="card-top">
                    <span className="project-icon">
                      <Icon name="building" size={24} />
                    </span>
                    <Badge>{p.status}</Badge>
                  </div>
                  <span className="project-code" dir="ltr">
                    {p.code}
                  </span>
                  <h3>{p.name}</h3>
                  <p className="muted">{p.client}</p>
                  <p className="muted">
                    עדכון אחרון:{" "}
                    {office?.updated_at
                      ? new Date(office.updated_at).toLocaleDateString("he-IL")
                      : "טרם עודכן"}
                  </p>
                  {p.transferred_from && (
                    <Badge>הועבר מ{p.transferred_from}</Badge>
                  )}
                  <div className="stage-row">
                    <span className="muted">שלב פרויקט</span>
                    <strong>{p.current_stage}</strong>
                  </div>
                  <div className="card-bottom">
                    <span
                      className={
                        condition === "תקין"
                          ? "condition-ok"
                          : condition === "לא סווג"
                            ? "muted"
                            : "condition-warning"
                      }
                    >
                      <span className="dot" />
                      {condition}
                    </span>
                    <span className="open-project">
                      פתיחת פרויקט <Icon name="arrow" size={16} />
                    </span>
                  </div>
                </button>
              </article>
            );
          })}
        </div>
      </section>
      <section className="section-heading">
        <div>
          <h2>עוד בסביבת העבודה</h2>
          <p className="muted">דיווחים אישיים ועדכוני משרד</p>
        </div>
      </section>
      <div className="shortcut-grid">
        {[
          {
            page: "car",
            icon: "car",
            title: "דיווח רכב",
            text: "עדכון קריאת קילומטרז׳ ודיווח חודשי",
          },
          {
            page: "personal",
            icon: "user",
            title: "אישי",
            text: "בקשות חופשה, מחלה ומעקב אישורים",
          },
          {
            page: "office",
            icon: "status",
            title: "סטטוס פרויקט משרדית",
            text: "תמונת מצב משרדית לכל הפרויקטים",
          },
        ].map((s) => (
          <button
            className="shortcut"
            key={s.page}
            onClick={() => onNavigate(s.page)}
          >
            <span className="shortcut-icon">
              <Icon name={s.icon} />
            </span>
            <span>
              <strong>{s.title}</strong>
              <small>{s.text}</small>
            </span>
            <Icon name="arrow" size={18} />
          </button>
        ))}
      </div>
    </>
  );
}
