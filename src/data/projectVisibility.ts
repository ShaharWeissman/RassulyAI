import type { AppData } from "../types";

// The AI row in the original portfolio was an office activity, not a project.
export const isVisibleProject = (project: { id: string }) =>
  project.id !== "shahar-11";

export function removeLocalPlaceholder(data: AppData): AppData {
  if (!data.projects.some((project) => !isVisibleProject(project))) return data;
  const projectRows = <T extends { project_id: string }>(rows: T[]) =>
    rows.filter((row) => row.project_id !== "shahar-11");
  return {
    ...data,
    projects: data.projects.filter(isVisibleProject),
    project_assignments: projectRows(data.project_assignments),
    office_project_status: projectRows(data.office_project_status),
    requirements_tasks: projectRows(data.requirements_tasks),
    project_costs: projectRows(data.project_costs),
    protocols: projectRows(data.protocols),
    project_status_updates: projectRows(data.project_status_updates),
  };
}
