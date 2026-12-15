import { useState } from "react";
import type { Project, ProjectCost, OfficeProjectStatus } from "../../types";
import { Badge, Modal } from "../ui";
import OfficeStatusForm from "./OfficeStatusForm";
import {
  officeFinancials,
  statusDate,
  defaultScheduleNotes,
  defaultBudgetNotes,
} from "../../utils/officeStatus";
import { costMoney, projectCostTotals } from "../../utils/projectCostTotals";
export default function OfficeGeneralStatus({
  project,
  costs,
  value,
  onSave,
  readOnly = false,
  isAdmin = false,
}: {
  project: Project;
  costs: ProjectCost[];
  value: OfficeProjectStatus;
  onSave: (status: OfficeProjectStatus) => void;
  readOnly?: boolean;
  isAdmin?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const financial = officeFinancials(project, costs, value);
  return (
    <section
      className="panel office-general-status"
      aria-label="סטטוס כללי לפרויקט"
    >
      <header className="office-status-heading">
        <div>
          <h2>סטטוס כללי</h2>
          <Badge>{value.condition}</Badge>
        </div>
        <button disabled={readOnly} onClick={() => setEditing(true)}>
          עריכת סטטוס כללי
        </button>
      </header>
      <dl className="office-general-grid">
        <div>
          <dt>סטטוס כללי</dt>
          <dd>{value.short_status || "טרם נבחר"}</dd>
          <small>מילוי עצמאי · תמונת מצב תמציתית</small>
        </div>
        <div>
          <dt>לו״ז לגמר השלב</dt>
          <dd>{statusDate(value.stage_due_date)}</dd>
          <small>מילוי עצמאי</small>
        </div>
        <div>
          <dt>הערות ללו״ז לגמר השלב</dt>
          <dd>
            {value.schedule_notes ||
              (!value.status_version ? defaultScheduleNotes : "לא הוזנו הערות")}
          </dd>
          <small>מילוי עצמאי</small>
        </div>
        <div>
          <dt>היקף כספי · נטו עלויות הקמה</dt>
          <dd>{costMoney(financial.scope)}</dd>
          <small>{financial.origin}</small>
        </div>
        <div>
          <dt>מקור ההיקף הכספי</dt>
          <dd>{value.budget_source || "טרם נבחר"}</dd>
          <small>בחירה מרשימה</small>
        </div>
        <div>
          <dt>הערות להיקף הכספי</dt>
          <dd>
            {value.budget_notes ||
              (!value.status_version ? defaultBudgetNotes : "לא הוזנו הערות")}
          </dd>
          <small>מילוי עצמאי</small>
        </div>
        <div>
          <dt>יתרה לביצוע</dt>
          <dd>
            {financial.execution
              ? costMoney(financial.remaining)
              : "לא רלוונטי לשלב זה"}
          </dd>
          <small>
            {financial.execution && value.remaining_mode === "manual"
              ? "מילוי עצמאי"
              : financial.execution
                ? financial.cumulative === null
                  ? "נדרש חשבון קבלן מצטבר נטו"
                  : "היקף פחות חשבון מצטבר " +
                    (financial.invoice?.number || financial.invoice?.filename) +
                    " · " +
                    costMoney(financial.cumulative)
                : "מחושב בפרויקטים בביצוע"}
          </small>
        </div>
        <div>
          <dt>הגורם הנדרש לעדכון</dt>
          <dd>{value.update_owner || "לא נדרש"}</dd>
          <small>בחירה / מילוי</small>
        </div>
        <div>
          <dt>בדיקה ועדכון אחרון</dt>
          <dd>{statusDate(value.updated_at)}</dd>
          <small>עדכון אוטומטי בשמירה</small>
        </div>
      </dl>
      <footer className="office-general-footer">
        <span>
          סה״כ עלות פרויקט כולל מע״מ{" "}
          <strong>
            {costMoney(projectCostTotals(project, costs).includingVat)}
          </strong>
        </span>
        {financial.unpriced && (
          <span className="error">קיימים חריגים ללא מחיר; ההיקף חלקי.</span>
        )}
      </footer>
      {editing && (
        <Modal
          title={"עריכת סטטוס כללי · " + project.name}
          onClose={() => setEditing(false)}
        >
          <OfficeStatusForm
            value={value}
            project={project}
            costs={costs}
            scope="general"
            admin={isAdmin}
            onCancel={() => setEditing(false)}
            onSave={(status) => {
              onSave(status);
              setEditing(false);
            }}
          />
        </Modal>
      )}
    </section>
  );
}
