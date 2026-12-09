import { cloudClient } from "./cloudWorkspace";
import { readExcelWorkbook } from "../utils/importProjectCosts";

export interface OrganizationSkill {
  id: string;
  name: string;
  description: string;
  requirements: string;
  output: string;
  command: string;
  author: string;
  status: "מאושר" | "בתהליך אישור";
}
export function importSkillRegistry(bytes: Uint8Array): OrganizationSkill[] {
  for (const sheet of readExcelWorkbook(bytes).sheets) {
    const rows = sheet.rows();
    const index = rows.findIndex(
      (row) =>
        Object.values(row).includes("שם סקיל") &&
        Object.values(row).includes("סטטוס"),
    );
    if (index < 0) continue;
    const header = rows[index];
    const column = (title: string) =>
      Object.keys(header).find((key) => String(header[key]).trim() === title) ??
      "";
    if (
      [
        "שם סקיל",
        "תיאור",
        "דרישות - מה להעלות",
        "תוצר",
        "אופן הפעלה בצ'אט",
        "מאת",
        "סטטוס",
      ].some((title) => !column(title))
    )
      throw new Error(
        "חסרות עמודות במרשם הסקילים. יש להשתמש במבנה המרשם הארגוני.",
      );
    const records = rows
      .slice(index + 1)
      .filter((row) => String(row[column("שם סקיל")] ?? "").trim())
      .map((row, index) => ({
        id: "skill-" + (index + 1),
        name: String(row[column("שם סקיל")] ?? ""),
        description: String(row[column("תיאור")] ?? ""),
        requirements: String(row[column("דרישות - מה להעלות")] ?? ""),
        output: String(row[column("תוצר")] ?? ""),
        command: String(row[column("אופן הפעלה בצ'אט")] ?? ""),
        author: String(row[column("מאת")] ?? ""),
        status: String(
          row[column("סטטוס")] ?? "",
        ).trim() as OrganizationSkill["status"],
      }));
    if (
      !records.length ||
      records.length > 200 ||
      records.some(
        (record) =>
          !record.name ||
          !["מאושר", "בתהליך אישור"].includes(record.status) ||
          Object.values(record).some((value) => value.length > 6000),
      )
    )
      throw new Error("מרשם הסקילים אינו תקין או גדול מדי.");
    return records;
  }
  throw new Error("לא נמצא גיליון עם עמודות שם סקיל וסטטוס.");
}
export async function readOrganizationSkills(): Promise<{
  skills: OrganizationSkill[];
  revision: number;
}> {
  if (!cloudClient) throw new Error("אין חיבור לשרת.");
  const { data, error } = await cloudClient.rpc("organization_skills_read");
  if (error)
    throw new Error(
      error.code === "PGRST202"
        ? "יש להריץ את עדכון SQL למרשם הסקילים הארגוני."
        : "לא ניתן לטעון את מרשם הסקילים מהשרת.",
    );
  return data;
}
export async function saveOrganizationSkills(
  skills: OrganizationSkill[],
  revision: number,
): Promise<number> {
  const { data, error } = await cloudClient!.rpc("organization_skills_save", {
    payload: skills,
    expected_revision: revision,
  });
  if (error)
    throw new Error(
      error.message.includes("revision_conflict")
        ? "המרשם השתנה. רענן את המסך לפני יבוא נוסף."
        : "שמירת מרשם הסקילים נכשלה.",
    );
  return data;
}
