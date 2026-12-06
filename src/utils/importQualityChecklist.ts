import type { QualityChecklist } from "../types";
import { readExcelWorkbook } from "./importProjectCosts";

const label = (value: string | number | undefined) =>
  String(value ?? "")
    .trim()
    .replace(/[״"'׳]/g, "");
export function importQualityChecklist(
  bytes: Uint8Array,
  filename: string,
): QualityChecklist {
  for (const sheet of readExcelWorkbook(bytes).sheets) {
    const rows = sheet.rows();
    const start = rows.findIndex(
      (row) =>
        Object.values(row).some((value) =>
          ["תאור הסעיף", "תיאור הסעיף"].includes(label(value)),
        ) && Object.values(row).some((value) => label(value) === "הגשה"),
    );
    if (start < 0) continue;
    const header = rows[start];
    const keys = Object.keys(header).sort(
      (a, b) => a.length - b.length || a.localeCompare(b),
    );
    const description = keys.find((key) =>
      ["תאור הסעיף", "תיאור הסעיף"].includes(label(header[key])),
    )!;
    const serial = keys.find((key) =>
      ["מס סידורי", "מספר סידורי"].includes(label(header[key])),
    );
    const submission = keys.find((key) => label(header[key]) === "הגשה")!;
    const records = rows
      .slice(start + 1)
      .filter(
        (row) => label(row[description]) && (!serial || label(row[serial])),
      );
    if (!records.length) throw new Error("טבלת הבקרה נמצאה אך אין בה סעיפים.");
    if (records.length > 2000)
      throw new Error("ניתן לייבא עד 2,000 סעיפי בקרה.");
    return {
      filename,
      sheet: sheet.name,
      columns: keys.map((key) => String(header[key])),
      rows: records.map((row) => ({
        id: crypto.randomUUID(),
        values: keys.map((key) => String(row[key] ?? "")),
        status: ["√", "✓", "✔", "הוגש"].includes(label(row[submission]))
          ? "הוגש"
          : ["-", "חלקי", "בבדיקה", "חלקי / בבדיקה"].includes(
                label(row[submission]),
              )
            ? "בבדיקה"
            : "לא הוגש",
        note: "",
      })),
    };
  }
  throw new Error("לא נמצאה טבלת בקרה עם עמודות ״תאור הסעיף״ ו״הגשה״.");
}
