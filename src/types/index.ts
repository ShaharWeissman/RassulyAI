export const stages = [
  "תכנון ראשוני",
  "תכנון מפורט",
  "מכרז",
  "התקשרות",
  "ביצוע שוטף",
  "מסירות",
  "חשבון סופי",
  "שנת בדק",
  "אחר",
  "טרם הוגדר",
] as const;
export type Stage = (typeof stages)[number];
export type ProjectStatus = "פעיל" | "בהמתנה" | "הושלם";
export interface Worker {
  id: string;
  name: string;
  email: string;
}
export interface Project {
  id: string;
  name: string;
  client: string;
  status: ProjectStatus;
  current_stage: Stage;
  project_type: "תכנון" | "ביצוע" | "";
  code: string;
  manager_tasks?: string;
  variance_items?: CostVarianceItem[];
  schedule?: ProjectSchedule;
  quality_reports?: QualityReport[];
  quality_checklist?: QualityChecklist;
  contract_checklists?: Record<string, ContractChecklistItem[]>;
  contractor_invoices?: ContractorInvoice[];
  cost_workbook?: CostWorkbook;
  transferred_from?: string;
}
export interface ContractChecklistItem {
  id: string;
  title: string;
  note: string;
  done: boolean;
}
export interface ContractorInvoice {
  basis?: "cumulative" | "period";
  net_total?: number | null;
  id: string;
  filename: string;
  number: string;
  date: string;
  imported_at: string;
  chapters: { chapter: string; amount: number }[];
  declared_total: number | null;
}
export interface QualityChecklist {
  filename: string;
  sheet: string;
  columns: string[];
  rows: {
    id: string;
    values: string[];
    status: "לא הוגש" | "בבדיקה" | "הוגש";
    note: string;
  }[];
}
export interface CostConsultant {
  id: string;
  name: string;
  order: string;
  rate: number | null;
  basis: number | null;
  amount: number;
  rate_label?: string;
  paid?: number | null;
  balance?: number | null;
  forecast?: number | null;
  gap?: number | null;
  note?: string;
}
export interface CostWorkbook {
  filename: string;
  imported_at: string;
  consultants: CostConsultant[];
  additional_costs: { label: string; amount: number }[];
  consultants_total: number | null;
  variance_total: number | null;
  fees: number | null;
  vat_rate: number | null;
  approved_budget: number | null;
  source_before_vat: number | null;
  source_vat: number | null;
  source_including_vat: number | null;
}
export interface QualityReport {
  id: string;
  date: string;
  location: string;
  contractor: string;
  responsibility: "contractor" | "other" | "unknown";
  context: string;
  instruction: string;
  photos: { id: string; name: string; data: string }[];
  findings: {
    id: string;
    text: string;
    photoId: string;
    safety: boolean;
    selected: boolean;
  }[];
  actions: { id: string; text: string; selected: boolean }[];
}
export interface ProjectSchedule {
  workOrderDate: string;
  contractualEndDate: string;
  handoverDate: string;
  contractor?: {
    filename: string;
    original?: { path: string; contentType: string };
    activities: { name: string; start: string; end: string }[];
  };
}
export interface CostVarianceItem {
  id: string;
  code: string;
  chapter: string;
  description: string;
  amount: number | null;
  approval: "ממתין לאישור" | "אושר" | "לא אושר";
  note: string;
}
export interface ProjectAssignment {
  project_id: string;
  worker_id: string;
}
export interface ProjectStatusUpdate {
  id: string;
  project_id: string;
  current_stage: Stage;
  updated_at: string;
  worker_id: string;
}
export interface OfficeProjectStatus {
  report_updated_at?: string;
  manager_comments?: {
    id: string;
    text: string;
    created_at: string;
    author_id?: string;
    author_name?: string;
  }[];
  status_version?: 2;
  budget_mode?: "manual" | "source";
  remaining_mode?: "automatic" | "manual";
  remaining_amount?: number | null;
  blocker_responses?: { problem: string; solution: string }[];
  legacy_proposed_solution?: string;
  schedule_notes?: string;
  budget_source?: FinancialScopeSource;
  financial_inputs?: Partial<
    Record<
      FinancialScopeSource,
      { amount: number; filename: string; imported_at: string }
    >
  >;
  blockers?: string[];
  proposed_solution?: string;
  project_id: string;
  condition: "תקין" | "דורש תשומת לב" | "דורש טיפול" | "לא סווג";
  updated_at: string;
  short_status: string;
  manager_issue: string;
  detailed_status: string;
  stage_due_date: string;
  budget: number | null;
  budget_notes: string;
  update_owner: string;
  major_issues: string;
  followup_date: string;
  manager_notes: string;
  source: { workbook: string; sheet: string; row: number };
}
export type FinancialScopeSource =
  | "ראשוני"
  | "מפורט"
  | "אומדן למכרז"
  | "חוזה"
  | "טבלת עלויות"
  | "אחר";
export type TaskStatus = "פתוח" | "בטיפול" | "הושלם" | "באיחור";
export interface RequirementTask {
  origin?: "manager" | "personal";
  id: string;
  project_id: string;
  title: string;
  assignee: string;
  priority: "רגילה" | "גבוהה" | "נמוכה";
  due_date: string;
  status: TaskStatus;
  note: string;
}
export interface ProjectCost {
  id: string;
  project_id: string;
  chapter: string;
  contractual: number;
  approved: number;
  actual: number;
  exceptions: number;
  note: string;
  data_source?: "demo" | "manual" | "import";
}
export interface ProtocolItem {
  id: string;
  title: string;
  assignee: string;
  due_date: string;
  status: TaskStatus;
}
export interface Protocol {
  transcript?: string;
  id: string;
  project_id: string;
  protocol_type: string;
  date: string;
  participants: string;
  summary: string;
  items: ProtocolItem[];
  attachments: { name: string; size: number; type: string }[];
}
export interface Vehicle {
  id: string;
  label: string;
}
export interface MileageEntry {
  id: string;
  worker_id: string;
  vehicle_id: string;
  month: string;
  odometer: number;
  note: string;
}
export interface LeaveRequest {
  id: string;
  worker_id: string;
  kind: "חופשה" | "מחלה";
  from_date: string;
  to_date: string;
  note: string;
  status: "ממתין לאישור" | "אושר";
}
export interface AppData {
  presentation_revision?: number;
  workers: Worker[];
  projects: Project[];
  project_assignments: ProjectAssignment[];
  project_status_updates: ProjectStatusUpdate[];
  office_project_status: OfficeProjectStatus[];
  requirements_tasks: RequirementTask[];
  project_costs: ProjectCost[];
  protocols: Protocol[];
  vehicles: Vehicle[];
  mileage_entries: MileageEntry[];
  leave_requests: LeaveRequest[];
}
