import type { AppData, OfficeProjectStatus as OfficeStatus } from "../types";
import OfficeStatusTable from "../components/office-status/OfficeStatusTable";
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
      <OfficeStatusTable
        rows={data.projects.flatMap((project) => {
          const status = data.office_project_status.find(
            (row) => row.project_id === project.id,
          );
          return status
            ? [
                {
                  project,
                  status,
                  costs: data.project_costs.filter(
                    (row) => row.project_id === project.id,
                  ),
                },
              ]
            : [];
        })}
        onOpen={(project) => onOpen(project.id)}
        onSave={onSave}
      />
    </>
  );
}
