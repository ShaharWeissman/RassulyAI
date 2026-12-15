import { useState } from "react";
import type { OfficeProjectStatus, Project, ProjectCost } from "../../types";
import { Field, Modal, Table } from "../ui";
import {
  officeStatusHeaders,
  officeFinancials,
  statusDate,
  statusBlockers,
  statusSolutions,
  defaultScheduleNotes,
  defaultBudgetNotes,
} from "../../utils/officeStatus";
import { costMoney } from "../../utils/projectCostTotals";
import OfficeStatusForm from "./OfficeStatusForm";

export interface OfficeStatusTableRow {
  project: Project;
  status: OfficeProjectStatus;
  costs: ProjectCost[];
}
export default function OfficeStatusTable({
  rows,
  onOpen,
  onSave,
  admin = false,
  caption = "סטטוס פרויקטים משרדי",
}: {
  rows: OfficeStatusTableRow[];
  onOpen: (project: Project) => void;
  onSave?: (status: OfficeProjectStatus) => void;
  admin?: boolean;
  caption?: string;
}) {
  const [projectId, setProjectId] = useState("");
  const [editing, setEditing] = useState<{
    row: OfficeStatusTableRow;
    scope: "general" | "detailed";
  }>();
  return (
    <section className="office-status-table">
      <Field label="פרויקט · בחירה מרשימה">
        <select
          value={projectId}
          onChange={(event) => setProjectId(event.target.value)}
        >
          <option value="">כל הפרויקטים</option>
          {rows.map((row) => (
            <option key={row.project.id} value={row.project.id}>
              {row.project.name}
            </option>
          ))}
        </select>
      </Field>
      <Table
        caption={caption}
        headers={[...officeStatusHeaders, "הערות מנהל", "פעולות"]}
      >
        {rows
          .map((row, index) => ({ row, serial: index + 1 }))
          .filter(({ row }) => !projectId || row.project.id === projectId)
          .map(({ row, serial }) => {
            const { project, status, costs } = row;
            const financial = officeFinancials(project, costs, status);
            return (
              <tr key={project.id}>
                <td>{serial}</td>
                <th scope="row">
                  <button
                    className="text-button strong"
                    onClick={() => onOpen(project)}
                  >
                    {project.name}
                  </button>
                </th>
                <td>{status.short_status || "—"}</td>
                <td>{statusDate(status.stage_due_date)}</td>
                <td className="office-table-text">
                  {status.schedule_notes ||
                    (!status.status_version ? defaultScheduleNotes : "—")}
                </td>
                <td>{costMoney(financial.scope)}</td>
                <td>
                  {status.budget_source || "טרם נבחר"}
                  <small className="office-source-caption">
                    {financial.origin}
                  </small>
                </td>
                <td className="office-table-text">
                  {status.budget_notes ||
                    (!status.status_version ? defaultBudgetNotes : "—")}
                </td>
                <td>
                  {financial.execution
                    ? costMoney(financial.remaining)
                    : "לא רלוונטי"}
                  <small className="office-source-caption">
                    {status.remaining_mode === "manual"
                      ? "מילוי עצמאי"
                      : "חישוב אוטומטי"}
                  </small>
                </td>
                <td className="office-table-text">
                  {status.detailed_status || "—"}
                </td>
                <td>{status.update_owner || "לא נדרש"}</td>
                <td className="office-table-text">
                  {statusBlockers(status)
                    .map((text, i) => String(i + 1) + ". " + text)
                    .join("\n\n") || "—"}
                </td>
                <td className="office-table-text">
                  {statusSolutions(status) || "—"}
                </td>
                <td>{statusDate(status.updated_at)}</td>
                <td className="office-table-text">
                  {status.manager_notes || "—"}
                </td>
                <td>
                  <div className="office-table-actions">
                    <button onClick={() => onOpen(project)}>
                      פתיחת פרויקט
                    </button>
                    {onSave && (
                      <>
                        <button
                          onClick={() => setEditing({ row, scope: "general" })}
                        >
                          עריכת סטטוס כללי
                        </button>
                        <button
                          onClick={() => setEditing({ row, scope: "detailed" })}
                        >
                          עריכת סטטוס מפורט
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        {!rows.length && (
          <tr>
            <td colSpan={16}>אין פרויקטים להצגה.</td>
          </tr>
        )}
      </Table>
      {editing && onSave && (
        <Modal
          title={
            (editing.scope === "general"
              ? "עריכת סטטוס כללי · "
              : "עריכת סטטוס מפורט · ") + editing.row.project.name
          }
          onClose={() => setEditing(undefined)}
        >
          <OfficeStatusForm
            value={editing.row.status}
            project={editing.row.project}
            costs={editing.row.costs}
            scope={editing.scope}
            admin={admin}
            onCancel={() => setEditing(undefined)}
            onSave={(value) => {
              onSave(value);
              setEditing(undefined);
            }}
          />
        </Modal>
      )}
    </section>
  );
}
