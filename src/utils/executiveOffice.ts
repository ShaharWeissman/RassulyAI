import type {
  AppData,
  OfficeProjectStatus,
  Project,
  ProjectCost,
  Worker,
} from "../types";
import { isVisibleProject } from "../data/projectVisibility";
import { officeFinancials, statusBlockers, statusToday } from "./officeStatus";
import { managerComments } from "./managerComments";
export const EXECUTIVE_STALE_DAYS = 7;
export type ExecutiveWorkspace = Pick<
  AppData,
  | "workers"
  | "projects"
  | "project_assignments"
  | "office_project_status"
  | "project_costs"
>;
export interface ExecutiveRow {
  key: string;
  owner: Worker;
  project: Project;
  status: OfficeProjectStatus;
  costs: ProjectCost[];
  scope: number | null;
  remaining: number | null;
  basis: string;
  blockers: string[];
  notes: ReturnType<typeof managerComments>;
  stale: boolean;
  overdue: boolean;
  missingStatus: boolean;
}
export interface ExecutiveFilters {
  query: string;
  owners: string[];
  clients: string[];
  statuses: string[];
  stages: string[];
  condition: string;
  blockers: string;
  comments: string;
  updated: string;
  from: string;
  to: string;
  includeInactive: boolean;
}
export const emptyExecutiveFilters: ExecutiveFilters = {
  query: "",
  owners: [],
  clients: [],
  statuses: [],
  stages: [],
  condition: "",
  blockers: "",
  comments: "",
  updated: "",
  from: "",
  to: "",
  includeInactive: false,
};
export function executiveRows(
  workspaces: ExecutiveWorkspace[],
  today = statusToday(),
  staleDays = EXECUTIVE_STALE_DAYS,
): ExecutiveRow[] {
  return workspaces.flatMap((workspace) => {
    const owner = workspace.workers[0];
    if (!owner) return [];
    const assigned = new Set(
      workspace.project_assignments
        .filter((a) => a.worker_id === owner.id)
        .map((a) => a.project_id),
    );
    return workspace.projects
      .filter((p) => isVisibleProject(p) && assigned.has(p.id))
      .map((project) => {
        const saved = workspace.office_project_status.find(
          (s) => s.project_id === project.id,
        );
        const status = saved ?? {
          project_id: project.id,
          condition: "לא סווג",
          updated_at: "",
          short_status: "",
          manager_issue: "",
          detailed_status: "",
          stage_due_date: "",
          budget: null,
          budget_notes: "",
          update_owner: "",
          major_issues: "",
          followup_date: "",
          manager_notes: "",
          source: { workbook: "", sheet: "", row: 0 },
        };
        const costs = workspace.project_costs.filter(
          (c) => c.project_id === project.id,
        );
        const financial = officeFinancials(project, costs, status);
        const updated = Date.parse(
          status.report_updated_at ?? status.updated_at,
        );
        const stale =
          !Number.isFinite(updated) ||
          Date.parse(today) - updated > staleDays * 86400000;
        return {
          key: owner.id + "::" + project.id,
          owner,
          project,
          status,
          costs,
          scope: financial.scope,
          remaining: financial.remaining,
          basis: status.budget_source || "מקור לא צוין",
          blockers: statusBlockers(status).filter(Boolean),
          notes: managerComments(status),
          stale,
          overdue:
            project.status === "פעיל" &&
            !!status.stage_due_date &&
            status.stage_due_date < today,
          missingStatus: !saved,
        };
      });
  });
}
export function filterExecutiveRows(
  rows: ExecutiveRow[],
  filters: ExecutiveFilters,
) {
  const q = filters.query.trim().toLocaleLowerCase("he");
  return rows.filter(
    (row) =>
      (filters.includeInactive || row.project.status === "פעיל") &&
      (!filters.owners.length || filters.owners.includes(row.owner.id)) &&
      (!filters.clients.length ||
        filters.clients.includes(row.project.client)) &&
      (!filters.statuses.length ||
        filters.statuses.includes(row.status.short_status)) &&
      (!filters.stages.length ||
        filters.stages.includes(row.project.current_stage)) &&
      (!filters.condition || row.status.condition === filters.condition) &&
      (!filters.blockers ||
        (filters.blockers === "yes") === !!row.blockers.length) &&
      (!filters.comments ||
        (filters.comments === "yes") === !!row.notes.length) &&
      (!filters.updated ||
        (filters.updated === "stale"
          ? row.stale
          : filters.updated === "missing"
            ? !(row.status.report_updated_at ?? row.status.updated_at)
            : !row.stale)) &&
      (!filters.from ||
        (!!(row.status.report_updated_at ?? row.status.updated_at) &&
          (row.status.report_updated_at ?? row.status.updated_at) >=
            filters.from)) &&
      (!filters.to ||
        (!!(row.status.report_updated_at ?? row.status.updated_at) &&
          (row.status.report_updated_at ?? row.status.updated_at) <=
            filters.to)) &&
      (!q ||
        [
          row.project.name,
          row.project.code,
          row.project.client,
          row.owner.name,
          row.status.short_status,
          row.project.current_stage,
          row.status.detailed_status,
          row.status.schedule_notes,
          row.status.budget_notes,
          row.status.update_owner,
          row.status.manager_issue,
          row.status.proposed_solution,
          ...row.blockers,
          ...row.notes.map((n) => n.text),
        ]
          .join(" ")
          .toLocaleLowerCase("he")
          .includes(q)),
  );
}
export function uniqueExecutiveRows(rows: ExecutiveRow[]) {
  const map = new Map<string, ExecutiveRow>();
  for (const row of rows) {
    const old = map.get(row.project.id);
    if (!old) {
      map.set(row.project.id, row);
      continue;
    }
    const selected =
      (row.status.report_updated_at ?? row.status.updated_at) >
      (old.status.report_updated_at ?? old.status.updated_at)
        ? row
        : old;
    const notes = [
      ...new Map(
        [...old.notes, ...row.notes].map((note) => [note.id, note]),
      ).values(),
    ];
    map.set(row.project.id, {
      ...selected,
      notes,
      blockers: [...new Set([...old.blockers, ...row.blockers])],
    });
  }
  return [...map.values()];
}
export function executiveStats(rows: ExecutiveRow[]) {
  const unique = uniqueExecutiveRows(rows),
    active = unique.filter((r) => r.project.status === "פעיל");
  const financial = new Map<string, { amount: number; count: number }>();
  for (const row of active)
    if (row.scope !== null) {
      const group = financial.get(row.basis) ?? { amount: 0, count: 0 };
      group.amount += row.scope;
      group.count++;
      financial.set(row.basis, group);
    }
  return {
    managers: new Set(rows.map((r) => r.owner.id)).size,
    active: active.length,
    blocked: unique.filter((r) => r.blockers.length).length,
    stale: unique.filter((r) => r.stale).length,
    overdue: unique.filter((r) => r.overdue).length,
    notes: unique.reduce((n, r) => n + r.notes.length, 0),
    commented: unique.filter((r) => r.notes.length).length,
    missingFinancial: active.filter((r) => r.scope === null).length,
    financial,
  };
}
export type ExecutiveSort =
  | "name"
  | "status"
  | "due"
  | "scope"
  | "remaining"
  | "detail"
  | "blockers"
  | "updated"
  | "notes";
export function sortExecutiveRows(
  rows: ExecutiveRow[],
  key: ExecutiveSort,
  ascending: boolean,
) {
  const value = (row: ExecutiveRow) =>
    key === "name"
      ? row.project.name
      : key === "status"
        ? row.status.short_status
        : key === "due"
          ? row.status.stage_due_date || null
          : key === "detail"
            ? row.status.detailed_status
            : key === "blockers"
              ? row.blockers.length
              : key === "updated"
                ? (row.status.report_updated_at ?? row.status.updated_at) ||
                  null
                : key === "notes"
                  ? row.notes.length
                  : row[key];
  return [...rows].sort((a, b) => {
    const x = value(a),
      y = value(b);
    if (x === null) return y === null ? 0 : 1;
    if (y === null) return -1;
    const result =
      typeof x === "number" && typeof y === "number"
        ? x - y
        : String(x).localeCompare(String(y), "he");
    return ascending ? result : -result;
  });
}
