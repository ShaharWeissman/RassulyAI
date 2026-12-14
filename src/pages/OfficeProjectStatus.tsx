import type { AppData, OfficeProjectStatus as OfficeStatus } from "../types";
import OfficeGeneralStatus from "../components/office-status/OfficeGeneralStatus";
import OfficeStatusCard from "../components/office-status/OfficeStatusCard";
import ExportProjectsButton from "../components/ui/ExportProjectsButton";
import FileSkillAction from "../components/ui/FileSkillAction";
export default function OfficeProjectStatus({
  data,
  onSave,
  onOpen,
}: {
  data: AppData;
  onSave: (s: OfficeStatus) => void;
  onOpen: (id: string) => void;
}) {
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">מבט רוחבי</span>
          <h1>סטטוס פרויקט משרדית</h1>
          <p className="muted">עדכונים שוטפים מכל הפרויקטים שלך, במקום אחד.</p>
        </div>
        <span className="subtle-label">
          {data.projects.length} פרויקטים משויכים
        </span>
      </div>
      <div className="office-overview-actions">
        <FileSkillAction
          context="סטטוס פרויקטים משרדי"
          accept=".xlsx,.xls,.csv"
        />
        <ExportProjectsButton data={data} />
      </div>
      <div className="office-status-grid">
        {data.projects.map((project) => (
          <section key={project.id}>
            <h2>
              <button
                className="text-button strong"
                onClick={() => onOpen(project.id)}
              >
                {project.name}
              </button>
            </h2>
            <OfficeGeneralStatus
              project={project}
              costs={data.project_costs}
              value={
                data.office_project_status.find(
                  (status) => status.project_id === project.id,
                )!
              }
              onSave={onSave}
            />
            <OfficeStatusCard
              project={project}
              costs={data.project_costs}
              key={project.id}
              projectName={project.name}
              value={
                data.office_project_status.find(
                  (status) => status.project_id === project.id,
                )!
              }
              onSave={onSave}
              onOpen={() => onOpen(project.id)}
            />
          </section>
        ))}
      </div>
    </>
  );
}
