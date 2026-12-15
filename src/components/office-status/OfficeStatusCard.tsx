import { managerComments } from "../../utils/managerComments";
import { useState } from "react";
import type { OfficeProjectStatus, Project, ProjectCost } from "../../types";
import { Modal } from "../ui";
import OfficeStatusForm from "./OfficeStatusForm";
import {
  statusBlockers,
  statusDate,
  statusResponses,
} from "../../utils/officeStatus";
export default function OfficeStatusCard({
  value,
  projectName,
  project,
  costs = [],
  onSave,
  readOnly = false,
  isAdmin = false,
  onOpen,
}: {
  value: OfficeProjectStatus;
  projectName: string;
  project: Project;
  costs?: ProjectCost[];
  onSave: (status: OfficeProjectStatus) => void;
  readOnly?: boolean;
  isAdmin?: boolean;
  onOpen?: () => void;
}) {
  const [editing, setEditing] = useState<"detailed" | "manager">();
  const blockers = statusBlockers(value);
  const responses = statusResponses(value);
  return (
    <>
      <article className="panel office-detailed-status">
        <header className="office-status-heading">
          <div>
            {onOpen ? (
              <button className="text-button strong" onClick={onOpen}>
                {projectName}
              </button>
            ) : (
              <h2>סטטוס מפורט</h2>
            )}
            <small className="muted">
              בדיקה ועדכון אחרון · {statusDate(value.updated_at)}
            </small>
          </div>
          <button disabled={readOnly} onClick={() => setEditing("detailed")}>
            עריכה
          </button>
        </header>
        <div className="office-status-columns" dir="rtl">
          <section>
            <h3>סטטוס מפורט</h3>
            <p>{value.detailed_status || "טרם הוזן סטטוס מפורט."}</p>
            <dl className="office-detail-fields">
              <div>
                <dt>הגורם הנדרש לעדכון</dt>
                <dd>{value.update_owner || "לא נדרש"}</dd>
              </div>
              <div>
                <dt>תאריך בדיקה ועדכון אחרון</dt>
                <dd>{statusDate(value.updated_at)}</dd>
              </div>
            </dl>
            {value.manager_issue && (
              <div className="office-legacy-note">
                <strong>נושא קודם לטיפול מנהל</strong>
                <p>{value.manager_issue}</p>
              </div>
            )}
          </section>
          <section>
            <h3>בעיות / חסמים</h3>
            {!value.blockers && value.major_issues && (
              <small className="muted">
                תוכן מהעדכון הקודם. ניתן להפריד לחסמים ולפתרונות באמצעות עריכה.
              </small>
            )}
            {blockers.length ? (
              <ol>
                {blockers.map((text, index) => (
                  <li key={index}>{text}</li>
                ))}
              </ol>
            ) : (
              <p className="muted">לא דווחו חסמים.</p>
            )}
          </section>
          <section>
            <h3>פתרונות מוצעים</h3>
            {responses.length ? (
              <ol>
                {responses.map((row, index) => (
                  <li key={index}>
                    <strong>מענה לחסם {index + 1}</strong>
                    <p>{row.solution || "טרם שויך פתרון לחסם זה."}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted">לא דווחו חסמים הדורשים פתרון.</p>
            )}
            {value.legacy_proposed_solution ||
            (!value.blocker_responses &&
              responses.length !== 1 &&
              value.proposed_solution) ? (
              <div className="office-legacy-note">
                <strong>נוסח קודם לשיוך</strong>
                <p>
                  {value.legacy_proposed_solution || value.proposed_solution}
                </p>
              </div>
            ) : null}
          </section>
          <section className="office-manager-notes">
            <div className="office-manager-heading">
              <h3>הערות מנהל</h3>
              {isAdmin && (
                <button
                  disabled={readOnly}
                  onClick={() => setEditing("manager")}
                >
                  עריכה
                </button>
              )}
            </div>
            <small className="muted">עריכה לאדמין בלבד</small>
            {managerComments(value).length ? (
              <ol className="manager-comment-list">
                {managerComments(value).map((comment) => (
                  <li key={comment.id}>{comment.text}</li>
                ))}
              </ol>
            ) : (
              <p>אין הערות מנהל.</p>
            )}
          </section>
        </div>
      </article>
      {editing && (
        <Modal
          title={
            editing === "manager"
              ? "הערות מנהל · " + projectName
              : "עריכת סטטוס מפורט · " + projectName
          }
          onClose={() => setEditing(undefined)}
        >
          <OfficeStatusForm
            value={value}
            project={project}
            costs={costs}
            scope={editing}
            admin={isAdmin}
            onCancel={() => setEditing(undefined)}
            onSave={(status) => {
              onSave(status);
              setEditing(undefined);
            }}
          />
        </Modal>
      )}
    </>
  );
}
