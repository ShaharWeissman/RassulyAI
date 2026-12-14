import {
  officeFinancials,
  statusBlockers,
  statusDate,
} from "../utils/officeStatus";
import { costMoney } from "../utils/projectCostTotals";
import { isVisibleProject } from "../data/projectVisibility";
import { useEffect, useState } from "react";
import { Badge, Field, Table } from "../components/ui";
import FileSkillAction from "../components/ui/FileSkillAction";
import { demoWorkers } from "../data/auth";
import { approveLeaveRequest, fetchWorkspace } from "../data/cloudWorkspace";
import type { AppData } from "../types";
import { downloadExcel, workbookBytes } from "../utils/excel";

type Section = "dashboard" | "car" | "personal" | "clients" | "office";
const titles: Record<Section, string> = {
  dashboard: "כל הפרויקטים",
  car: "דיווחי רכב",
  personal: "אישור חופשות ומחלה",
  clients: "לקוחות ומזמיני עבודה",
  office: "סטטוס פרויקטים משרדי",
};
const mileageHeaders = ["מנהל פרויקט", "רכב", "חודש", "קילומטרז׳", "הערות"];

export default function AdminOverview({
  section,
  onProject,
}: {
  section: Section;
  onProject: (owner: string, project: string) => void;
}) {
  const [workspaces, setWorkspaces] = useState<AppData[]>();
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [owner, setOwner] = useState("");
  const [client, setClient] = useState("");
  const [period, setPeriod] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [leaveKind, setLeaveKind] = useState("");
  const [approving, setApproving] = useState(false);
  const [approvalNotice, setApprovalNotice] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all(
      demoWorkers
        .filter((w) => w.id !== "admin")
        .map((w) => fetchWorkspace(w.id)),
    )
      .then((result) => {
        if (active) setWorkspaces(result.map((w) => w.data));
      })
      .catch(() => {
        if (active) setError("טעינת סביבות העבודה נכשלה.");
      });
    return () => {
      active = false;
    };
  }, [reload]);
  const managers = workspaces?.flatMap((w) => w.workers) ?? [];
  const matches = (...values: string[]) =>
    values.some((value) =>
      value.toLowerCase().includes(search.trim().toLowerCase()),
    );
  const scoped = (workspaces ?? []).filter(
    (w) => !owner || w.workers[0]?.id === owner,
  );
  const title = titles[section];
  const projectSection =
    section === "dashboard" || section === "office" || section === "clients";
  const projects = scoped.flatMap((w) =>
    w.projects
      .filter(
        (p) =>
          isVisibleProject(p) &&
          (!client || p.client === client) &&
          (!status ||
            (section === "office"
              ? (w.office_project_status.find((row) => row.project_id === p.id)
                  ?.condition ?? "לא סווג") === status
              : p.status === status)) &&
          matches(p.name, p.client, p.code),
      )
      .map((project) => ({
        project,
        costs: w.project_costs.filter((cost) => cost.project_id === project.id),
        worker: w.workers[0],
        office: w.office_project_status.find(
          (row) => row.project_id === project.id,
        ),
      })),
  );
  const groups = new Map<string, typeof projects>();
  for (const row of projects) {
    const name = row.project.client.trim() || "מזמין לא צוין";
    const group = groups.get(name);
    if (group) group.push(row);
    else groups.set(name, [row]);
  }
  const clientGroups = Array.from(groups).sort(([a], [b]) =>
    a.localeCompare(b, "he"),
  );
  const mileage = scoped
    .flatMap((w) =>
      w.mileage_entries.map((entry) => ({
        entry,
        worker: w.workers[0],
        vehicle:
          w.vehicles.find((v) => v.id === entry.vehicle_id)?.label ??
          entry.vehicle_id,
      })),
    )
    .filter(
      ({ entry, worker, vehicle }) =>
        (!period || entry.month.startsWith(period)) &&
        matches(worker.name, vehicle, entry.note),
    )
    .sort((a, b) => b.entry.month.localeCompare(a.entry.month));
  const requests = scoped
    .flatMap((w) =>
      w.leave_requests.map((entry) => ({ entry, worker: w.workers[0] })),
    )
    .filter(
      ({ entry, worker }) =>
        (!period ||
          (entry.from_date.slice(0, 7) <= period &&
            entry.to_date.slice(0, 7) >= period)) &&
        (!status || entry.status === status) &&
        (!leaveKind || entry.kind === leaveKind) &&
        matches(worker.name, entry.kind, entry.status),
    )
    .sort((a, b) => b.entry.from_date.localeCompare(a.entry.from_date));
  const count = projectSection
    ? projects.length
    : section === "car"
      ? mileage.length
      : requests.length;
  function exportMileage() {
    const rows = mileage.map(({ worker, vehicle, entry }) =>
      [worker.name, vehicle, entry.month, entry.odometer, entry.note].map(
        (value) => ({ value }),
      ),
    );
    const workbook = workbookBytes([
      {
        name: titles.car,
        headerRow: 1,
        dataEndRow: rows.length + 1,
        widths: [26, 28, 14, 16, 45],
        rows: [mileageHeaders.map((value) => ({ value, style: 1 })), ...rows],
      },
    ]);
    downloadExcel(workbook, period ? `דיווחי רכב - ${period}` : titles.car);
  }
  async function approve(workerId: string, requestId: string) {
    if (approving) return;
    setApproving(true);
    setError("");
    setApprovalNotice("");
    try {
      await approveLeaveRequest(workerId, requestId);
      setWorkspaces((items) =>
        items?.map((workspace) =>
          workspace.workers[0]?.id === workerId
            ? {
                ...workspace,
                leave_requests: workspace.leave_requests.map((entry) =>
                  entry.id === requestId ? { ...entry, status: "אושר" } : entry,
                ),
              }
            : workspace,
        ),
      );
      setApprovalNotice("הבקשה אושרה.");
      setReload((value) => value + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "האישור נכשל.");
    } finally {
      setApproving(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">תצוגת מנהל מערכת</span>
          <h1>{title}</h1>
          <p className="muted">נתונים מכל מנהלי הפרויקטים.</p>
        </div>
        <div className="inline-actions">
          {section === "car" && (
            <button
              className="primary"
              disabled={!mileage.length}
              onClick={exportMileage}
            >
              ייצוא לאקסל
            </button>
          )}
          {section === "office" && (
            <FileSkillAction
              context="סטטוס פרויקטים משרדי"
              accept=".xlsx,.xls,.csv"
            />
          )}
          <button
            onClick={() => {
              setError("");
              setReload((n) => n + 1);
            }}
          >
            רענון
          </button>
        </div>
      </div>
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {!workspaces && !error && <p role="status">טוען את נתוני המנהלים…</p>}
      {approvalNotice && (
        <p className="notice" role="status">
          {approvalNotice}
        </p>
      )}
      {workspaces && (
        <section className="panel">
          <div className="billing-filters">
            <Field label="מנהל פרויקט">
              <select value={owner} onChange={(e) => setOwner(e.target.value)}>
                <option value="">כולם</option>
                {managers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="חיפוש">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </Field>
            {projectSection ? (
              <Field label="מזמין עבודה">
                <select
                  value={client}
                  onChange={(e) => setClient(e.target.value)}
                >
                  <option value="">כולם</option>
                  {Array.from(
                    new Set(
                      workspaces
                        .flatMap((w) => w.projects.map((p) => p.client))
                        .filter(Boolean),
                    ),
                  )
                    .sort()
                    .map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                </select>
              </Field>
            ) : (
              <Field label="חודש">
                <input
                  type="month"
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                />
              </Field>
            )}
            {section !== "car" && section !== "clients" && (
              <Field label="סטטוס">
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="">הכול</option>
                  {(section === "office"
                    ? ["תקין", "דורש תשומת לב", "דורש טיפול", "לא סווג"]
                    : section === "dashboard"
                      ? ["פעיל", "בהמתנה", "הושלם"]
                      : ["ממתין לאישור", "אושר"]
                  ).map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </Field>
            )}
            {section === "personal" && (
              <Field label="סוג בקשה">
                <select
                  value={leaveKind}
                  onChange={(event) => setLeaveKind(event.target.value)}
                >
                  <option value="">הכול</option>
                  <option>חופשה</option>
                  <option>מחלה</option>
                </select>
              </Field>
            )}
          </div>
          {section === "dashboard" && (
            <Table
              caption={title}
              headers={[
                "פרויקט",
                "מזמין עבודה",
                "מנהל",
                "שלב",
                "סטטוס",
                "פעולה",
              ]}
            >
              {projects.map(({ project, worker }) => (
                <tr key={`${worker.id}/${project.id}`}>
                  <th scope="row">{project.name}</th>
                  <td>{project.client || "—"}</td>
                  <td>{worker.name}</td>
                  <td>{project.current_stage}</td>
                  <td>
                    <Badge>{project.status}</Badge>
                  </td>
                  <td>
                    <button onClick={() => onProject(worker.id, project.id)}>
                      פתיחת פרויקט
                    </button>
                  </td>
                </tr>
              ))}
            </Table>
          )}
          {section === "clients" && (
            <Table
              caption={title}
              headers={[
                "לקוח / מזמין עבודה",
                "סה״כ פרויקטים",
                "פעילים",
                "מנהלי פרויקטים",
              ]}
            >
              {clientGroups.map(([name, rows]) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td>{rows.length}</td>
                  <td>
                    {rows.filter((row) => row.project.status === "פעיל").length}
                  </td>
                  <td>
                    {Array.from(
                      new Set(rows.map((row) => row.worker.name)),
                    ).join(", ")}
                  </td>
                </tr>
              ))}
            </Table>
          )}
          {section === "office" &&
            managers.map((worker) => {
              const rows = projects.filter(
                (row) => row.worker.id === worker.id,
              );
              if (!rows.length) return null;
              return (
                <section key={worker.id}>
                  <div className="panel-heading">
                    <h2>{worker.name}</h2>
                    <span className="muted">{rows.length} פרויקטים</span>
                  </div>
                  <Table
                    caption={`סטטוס משרדי — ${worker.name}`}
                    headers={[
                      "פרויקט",
                      "סטטוס כללי",
                      "לו״ז לגמר השלב",
                      "הערות ללו״ז",
                      "היקף כספי נטו",
                      "מקור היקף כספי",
                      "הערות להיקף הכספי",
                      "יתרה לביצוע",
                      "סטטוס מפורט",
                      "בעיות / חסמים",
                      "פתרון מוצע",
                      "בדיקה ועדכון אחרון",
                      "הערות מנהל",
                      "פעולה",
                    ]}
                  >
                    {rows.map(({ project, office, costs }) => {
                      const financial = office
                        ? officeFinancials(project, costs, office)
                        : undefined;
                      return (
                        <tr key={project.id}>
                          <th scope="row">{project.name}</th>
                          <td>{office?.short_status || "—"}</td>
                          <td>{statusDate(office?.stage_due_date ?? "")}</td>
                          <td>{office?.schedule_notes || "—"}</td>
                          <td>{costMoney(financial?.scope ?? null)}</td>
                          <td>
                            {office?.budget_source || "טרם נבחר"}
                            <small className="office-source-caption">
                              {financial?.origin}
                            </small>
                          </td>
                          <td>{office?.budget_notes || "—"}</td>
                          <td>
                            {financial?.execution
                              ? costMoney(financial.remaining)
                              : "לא רלוונטי"}
                          </td>
                          <td className="office-table-text">
                            {office?.detailed_status || "—"}
                          </td>
                          <td className="office-table-text">
                            {office
                              ? statusBlockers(office).join("\n\n") || "—"
                              : "—"}
                          </td>
                          <td className="office-table-text">
                            {office?.proposed_solution || "—"}
                          </td>
                          <td>{statusDate(office?.updated_at ?? "")}</td>
                          <td className="office-table-text">
                            {office?.manager_notes || "—"}
                          </td>
                          <td>
                            <button
                              onClick={() => onProject(worker.id, project.id)}
                            >
                              פתיחת פרויקט
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </Table>
                </section>
              );
            })}
          {section === "car" && (
            <Table caption={title} headers={mileageHeaders}>
              {mileage.map(({ entry, worker, vehicle }) => (
                <tr key={`${worker.id}/${entry.id}`}>
                  <td>{worker.name}</td>
                  <td>{vehicle}</td>
                  <td>{entry.month}</td>
                  <td>{entry.odometer.toLocaleString("he-IL")}</td>
                  <td>{entry.note || "—"}</td>
                </tr>
              ))}
            </Table>
          )}
          {section === "personal" && (
            <Table
              caption={title}
              headers={[
                "מנהל פרויקט",
                "סוג",
                "מתאריך",
                "עד תאריך",
                "סטטוס",
                "הערה",
                "פעולה",
              ]}
            >
              {requests.map(({ entry, worker }) => (
                <tr key={`${worker.id}/${entry.id}`}>
                  <td>{worker.name}</td>
                  <td>{entry.kind}</td>
                  <td>{entry.from_date}</td>
                  <td>{entry.to_date}</td>
                  <td>
                    <Badge>{entry.status}</Badge>
                  </td>
                  <td>{entry.note || "—"}</td>
                  <td>
                    {entry.status === "ממתין לאישור" ? (
                      <button
                        className="primary"
                        disabled={approving}
                        onClick={() => void approve(worker.id, entry.id)}
                      >
                        אישור בקשה
                      </button>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </Table>
          )}
          {!count && (
            <p className="billing-empty">אין רשומות התואמות למסננים.</p>
          )}
        </section>
      )}
    </>
  );
}
