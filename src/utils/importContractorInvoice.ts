import type { ContractorInvoice } from "../types";
import { readExcelWorkbook } from "./importProjectCosts";
import { csvRows } from "./importContractorSchedule";
const clean = (value: unknown) =>
  String(value ?? "")
    .trim()
    .replace(/[״"'׳:]/g, "")
    .replace(/\s+/g, " ");
function amount(value: unknown) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const text = String(value ?? "").replace(/[₪,\s\u200e\u200f]/g, "");
  const normalized = /^\(.+\)$/.test(text) ? "-" + text.slice(1, -1) : text;
  const parsed = /^[-+]?\d+(\.\d+)?$/.test(normalized)
    ? Number(normalized)
    : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}
export function importContractorInvoice(
  bytes: Uint8Array,
  filename: string,
): ContractorInvoice {
  if (bytes.length > 12000000) throw new Error("ניתן להעלות קובץ עד 12 מגה.");
  const sheets = /\.csv$/i.test(filename)
    ? [",", ";", "\t"].map((separator) => ({
        rows: () =>
          csvRows(
            new TextDecoder().decode(bytes).replace(/^\uFEFF/, ""),
            separator,
          ),
      }))
    : readExcelWorkbook(bytes).sheets;
  for (const sheet of sheets) {
    const rows = sheet.rows();
    const columns = (row: Record<string, string | number>, labels: string[]) =>
      Object.keys(row).find((key) => labels.includes(clean(row[key])));
    const start = rows.findIndex(
      (row) =>
        columns(row, ["פרק", "שם פרק", "תיאור פרק", "תאור פרק"]) &&
        columns(row, [
          "סכום",
          "עלות",
          "סהכ",
          "סהכ לפרק",
          "סכום מצטבר",
          "סכום חשבון",
          "לתשלום",
        ]),
    );
    if (start < 0) continue;
    const headings = rows[start];
    const chapterKey =
      columns(headings, ["שם פרק", "תיאור פרק", "תאור פרק"]) ??
      columns(headings, ["פרק"])!;
    const amountKey = columns(headings, [
      "סכום",
      "עלות",
      "סהכ",
      "סהכ לפרק",
      "סכום מצטבר",
      "סכום חשבון",
      "לתשלום",
    ])!;
    const grouped = new Map<string, number>();
    let declared: number | null = null;
    for (const row of rows.slice(start + 1)) {
      const chapter = clean(row[chapterKey]);
      if (!chapter) continue;
      const value = amount(row[amountKey]);
      if (/^(סהכ|סך הכל)( חשבון| לחשבון| כללי)?$/.test(chapter)) {
        if (value === null)
          throw new Error("סה״כ החשבון אינו מספר שמור בקובץ.");
        declared = value;
        break;
      }
      if (value === null)
        throw new Error(
          `חסר סכום מספרי בפרק ״${chapter}״. יש לחשב ולשמור את האקסל או להעלות טבלת פרקים וסכומים.`,
        );
      if (/^(סהכ|סך הכל) /.test(chapter)) continue;
      const sum = (grouped.get(chapter) ?? 0) + value;
      if (!Number.isFinite(sum)) throw new Error("סכומי החשבון גדולים מדי.");
      grouped.set(chapter, sum);
      if (grouped.size > 500)
        throw new Error("ניתן לייבא עד 500 פרקים לחשבון.");
    }
    if (!grouped.size) throw new Error("לא נמצאו סכומי פרקים בחשבון.");
    if (
      !Number.isFinite(
        [...grouped.values()].reduce((sum, value) => sum + value, 0),
      )
    )
      throw new Error("סכומי החשבון גדולים מדי.");
    return {
      id: crypto.randomUUID(),
      filename,
      number: "",
      date: "",
      imported_at: new Date().toISOString(),
      chapters: [...grouped].map(([chapter, amount]) => ({ chapter, amount })),
      declared_total: declared,
    };
  }
  throw new Error("נדרשות עמודות ״פרק״ ו״סכום״ בקובץ XLSX או CSV.");
}
