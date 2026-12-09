import { cloudClient } from "./cloudWorkspace";
import type { AppData } from "../types";
import type { CompanyProject } from "./companyProjects";
export interface CompanyProjectSnapshot {
  project: CompanyProject;
  data: AppData;
}
export async function loadCompanyProject(
  projectId: string,
): Promise<CompanyProjectSnapshot> {
  const { data, error } = await cloudClient!.rpc("company_project_read", {
    project_id: projectId,
  });
  if (error)
    throw new Error(
      error.code === "PGRST202"
        ? "יש להריץ את עדכון SQL לפתיחת פרויקטי חברה לצפייה."
        : "לא ניתן לפתוח את הפרויקט לצפייה.",
    );
  return data;
}
export function localCompanyProject(
  data: AppData,
  project: CompanyProject,
): CompanyProjectSnapshot {
  const only = <T extends { project_id: string }>(rows: T[]) =>
    rows.filter((row) => row.project_id === project.id);
  return {
    project,
    data: {
      ...data,
      workers: data.workers.filter((worker) => worker.id === project.owner_id),
      projects: data.projects.filter((item) => item.id === project.id),
      project_assignments: only(data.project_assignments),
      office_project_status: only(data.office_project_status),
      project_costs: only(data.project_costs),
      requirements_tasks: only(data.requirements_tasks),
      protocols: only(data.protocols),
      project_status_updates: only(data.project_status_updates),
      vehicles: [],
      mileage_entries: [],
      leave_requests: [],
    },
  };
}
export function withCompanyPreviews(
  data: AppData,
  previews: CompanyProjectSnapshot[],
): AppData {
  const projects = new Set(data.projects.map((project) => project.id));
  const snapshots = previews.filter(
    (snapshot) => !projects.has(snapshot.project.id),
  );
  return {
    ...data,
    projects: [...data.projects, ...snapshots.flatMap((s) => s.data.projects)],
    office_project_status: [
      ...data.office_project_status,
      ...snapshots.flatMap((s) => s.data.office_project_status),
    ],
    project_costs: [
      ...data.project_costs,
      ...snapshots.flatMap((s) => s.data.project_costs),
    ],
    requirements_tasks: [
      ...data.requirements_tasks,
      ...snapshots.flatMap((s) => s.data.requirements_tasks),
    ],
    protocols: [
      ...data.protocols,
      ...snapshots.flatMap((s) => s.data.protocols),
    ],
    project_status_updates: [
      ...data.project_status_updates,
      ...snapshots.flatMap((s) => s.data.project_status_updates),
    ],
  };
}
