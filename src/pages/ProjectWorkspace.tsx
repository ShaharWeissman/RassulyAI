import ModuleTabs from "../components/ui/ModuleTabs";
import { projectCostTotals, costMoney } from "../utils/projectCostTotals";
import FileSkillAction from "../components/ui/FileSkillAction";
import CreateSkillAction from "../components/ui/CreateSkillAction";
import { useState } from "react";
import type {
  AppData,
  OfficeProjectStatus,
  Project,
  ProjectCost,
  Protocol,
  RequirementTask,
} from "../types";
import { Badge, Modal } from "../components/ui";
import ProjectData from "../components/projects/ProjectData";
import ProjectSchedule from "../components/projects/ProjectSchedule";
import QualityModule from "../components/quality/QualityModule";
import ProjectCostSummary from "../components/costs/ProjectCostSummary";
import {
  primaryProjectModules,
  projectManagementTabs,
  projectModules,
  type ProjectDestination,
} from "../data/navigation";
import Costs from "../components/costs/Costs";
import Tasks from "../components/tasks/Tasks";
import Protocols from "../components/protocols/Protocols";
import OfficeStatusCard from "../components/office-status/OfficeStatusCard";
import type { ProjectCostImport } from "../utils/importProjectCosts";
export default function ProjectWorkspace({
  data,
  projectId,
  openIds,
  module,
  onModule,
  onOpen,
  onClose,
  onProjectSave,
  onOfficeSave,
  onTaskSave,
  onProtocolSave,
  onCostsSave,
  onCostsImport,
  workerName,
  isAdmin,
  readOnly = false,
}: {
  readOnly?: boolean;
  data: AppData;
  projectId: string;
  openIds: string[];
  module: string;
  onModule: (m: string) => void;
  onOpen: (id: string) => void;
  onClose: (id: string) => void;
  onProjectSave: (p: Project) => void;
  onOfficeSave: (s: OfficeProjectStatus) => void;
  onTaskSave: (t: RequirementTask) => void;
  onProtocolSave: (p: Protocol) => void;
  onCostsSave: (costs: ProjectCost[]) => void;
  onCostsImport: (projectId: string, data: ProjectCostImport) => void;
  workerName: string;
  isAdmin: boolean;
}) {
  const [picker, setPicker] = useState(false);
  const p = data.projects.find((p) => p.id === projectId)!;
  const office = data.office_project_status.find(
    (s) => s.project_id === projectId,
  )!;
  const costs = data.project_costs.filter(
    (c) =>
      c.project_id === p.id &&
      c.data_source !== "demo" &&
      !(
        c.note === "טרם הוזנו עלויות" &&
        [c.contractual, c.approved, c.actual, c.exceptions].every(
          (value) => value === 0,
        )
      ),
  );
  const managed = projectManagementTabs.some((tab) => tab.id === module);
  const totals = projectCostTotals(p, costs);
  return (
    <div className="project-workspace">
      <div className="project-tabs" role="tablist" aria-label="פרויקטים פתוחים">
        <button
          className="add-project"
          aria-label="הוספה או פתיחה של פרויקט נוסף"
          onClick={() => setPicker(true)}
        >
          + פתח פרויקט
        </button>
        {openIds
          .filter((id) => data.projects.some((project) => project.id === id))
          .map((id) => (
            <div
              className={
                "project-tab-shell " + (id === projectId ? "active" : "")
              }
              key={id}
            >
              <button
                role="tab"
                aria-selected={id === projectId}
                onClick={() => onOpen(id)}
              >
                <span className="project-tab-dot" />
                {data.projects.find((project) => project.id === id)?.name}
              </button>
              <button
                className="close-project-tab"
                aria-label={
                  "סגירת פרויקט " +
                  data.projects.find((project) => project.id === id)?.name
                }
                title="סגירת לשונית"
                onClick={() => onClose(id)}
              >
                ×
              </button>
            </div>
          ))}
      </div>
      <div className="module-tabs" role="tablist" aria-label="מודולי פרויקט">
        {primaryProjectModules.map((tab) => (
          <button
            role="tab"
            aria-selected={
              tab.id === module || (tab.id === "management" && managed)
            }
            className={
              tab.id === module || (tab.id === "management" && managed)
                ? "active"
                : ""
            }
            key={tab.id}
            onClick={() => onModule(tab.id === "management" ? "tasks" : tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="page-heading project-heading">
        <div>
          <span className="eyebrow">
            פרויקט <bdi>{p.code}</bdi> / {p.client}
          </span>
          <div className="project-title-line">
            <h1>{p.name}</h1>
            <Badge>{p.status}</Badge>
          </div>
          <p className="muted">
            מזמין עבודה: {p.client || "לא צוין בקובץ"} · מנהל פרויקט:{" "}
            {workerName}
          </p>
        </div>
        <div className="project-heading-actions">
          <button
            className="primary"
            disabled={readOnly}
            onClick={() => onModule("office")}
          >
            עדכון סטטוס
          </button>
          <button onClick={() => onModule("data")}>נתוני פרויקט</button>
        </div>
      </div>
      {readOnly && (
        <p className="project-readonly-notice" role="status">
          צפייה בלבד בפרויקט של מנהל אחר. לשינויים יש לשייך את הפרויקט לטיפולך.
        </p>
      )}
      <dl className="workspace-summary">
        <div>
          <dt>סה״כ עלות פרויקט כולל מע״מ</dt>
          <dd>{costMoney(totals.includingVat)}</dd>
        </div>
        <div>
          <dt>סטטוס כללי</dt>
          <dd>{office.short_status || p.current_stage}</dd>
        </div>
        <div>
          <dt>לו״ז לגמר השלב</dt>
          <dd className="numeric">
            {office.stage_due_date
              ? new Intl.DateTimeFormat("he-IL").format(
                  new Date(`${office.stage_due_date}T12:00:00`),
                )
              : "טרם נקבע"}
          </dd>
        </div>
        <div>
          <dt>אומדן / תקציב לביצוע</dt>
          <dd>
            {office.budget === null
              ? "לא צוין"
              : new Intl.NumberFormat("he-IL", {
                  style: "currency",
                  currency: "ILS",
                  maximumFractionDigits: 0,
                }).format(office.budget)}
          </dd>
        </div>
        <div>
          <dt>הגורם הנדרש לעדכן</dt>
          <dd>{office.update_owner || workerName}</dd>
        </div>
        <div>
          <dt>עדכון אחרון</dt>
          <dd className="numeric">
            {office.updated_at
              ? new Intl.DateTimeFormat("he-IL").format(
                  new Date(`${office.updated_at}T12:00:00`),
                )
              : "טרם עודכן"}
          </dd>
        </div>
        <div>
          <dt>מצב משרדי</dt>
          <dd>
            <Badge>{office.condition}</Badge>
          </dd>
        </div>
      </dl>
      <div
        className="module-content"
        key={module}
        id="project-module-content"
        tabIndex={-1}
        role="tabpanel"
        aria-label={projectModules[module as ProjectDestination]}
      >
        {managed && (
          <ModuleTabs
            items={projectManagementTabs}
            value={module as "tasks" | "protocols" | "office"}
            onChange={onModule}
            label="ניהול הפרויקט"
            prefix="project-management"
          />
        )}
        {module !== "costs" && module !== "quality" && (
          <div className="project-tab-toolbar">
            <span />
            <div className="inline-actions">
              {module !== "schedule" && (
                <FileSkillAction
                  disabled={readOnly}
                  uploadOnly
                  accept={
                    module === "protocols" ? ".pdf,.docx,.xlsx,.txt" : undefined
                  }
                  context={projectModules[module as ProjectDestination]}
                />
              )}
              <CreateSkillAction
                context={projectModules[module as ProjectDestination]}
                projectName={p.name}
                scope={p.id + "-" + module}
              />
            </div>
          </div>
        )}
        {module === "data" && (
          <>
            <ProjectData
              project={p}
              onSave={onProjectSave}
              readOnly={readOnly}
            />
            <ProjectCostSummary project={p} costs={costs} compact />
          </>
        )}{" "}
        {module === "quality" && (
          <QualityModule
            key={p.id}
            project={p}
            readOnly={readOnly}
            chapters={costs.map((cost) => cost.chapter)}
            workspaceId={data.workers[0]?.id ?? ""}
            onSave={onProjectSave}
          />
        )}
        {module === "schedule" && (
          <ProjectSchedule
            key={p.id}
            projectId={p.id}
            readOnly={readOnly}
            stage={p.current_stage}
            value={p.schedule}
            onSave={(schedule) => onProjectSave({ ...p, schedule })}
          />
        )}
        {module === "costs" && (
          <Costs
            project={p}
            readOnly={readOnly}
            sourceBudget={office.budget}
            costs={costs}
            onSave={onCostsSave}
            onInvoicesSave={(contractor_invoices) =>
              onProjectSave({ ...p, contractor_invoices })
            }
            onImport={(result) => onCostsImport(p.id, result)}
            onVarianceSave={(items) =>
              onProjectSave({ ...p, variance_items: items })
            }
          />
        )}{" "}
        {module === "tasks" && (
          <Tasks
            projectId={p.id}
            assignee={data.workers[0]?.name ?? workerName}
            readOnly={readOnly}
            isAdmin={isAdmin}
            managerTasks={p.manager_tasks ?? ""}
            onManagerTasksSave={
              isAdmin && !readOnly
                ? (value) => onProjectSave({ ...p, manager_tasks: value })
                : undefined
            }
            tasks={data.requirements_tasks.filter((t) => t.project_id === p.id)}
            onSave={onTaskSave}
          />
        )}{" "}
        {module === "protocols" && (
          <Protocols
            projectId={p.id}
            workspaceId={data.workers[0]?.id ?? ""}
            readOnly={readOnly}
            protocols={data.protocols.filter((pr) => pr.project_id === p.id)}
            onSave={onProtocolSave}
          />
        )}{" "}
        {module === "office" && (
          <OfficeStatusCard
            key={p.id}
            readOnly={readOnly}
            value={office}
            projectName={p.name}
            onSave={onOfficeSave}
          />
        )}
      </div>
      {picker && (
        <Modal title="פתיחת פרויקט נוסף" onClose={() => setPicker(false)}>
          <div className="project-picker">
            {data.projects.map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  onOpen(p.id);
                  setPicker(false);
                }}
              >
                <span>
                  <strong>{p.name}</strong>
                  <small>{p.client}</small>
                </span>
                <span>{p.current_stage} ←</span>
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
