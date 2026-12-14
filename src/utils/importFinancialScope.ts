import { readExcelWorkbook } from "./importProjectCosts";
import { csvRows } from "./importContractorSchedule";
// Only an explicitly labelled net construction total is accepted; no guessing
// at VAT, chapter subtotals, consultants, or the last numeric cell of a file.
export function importFinancialScope(bytes: Uint8Array, filename: string) {
  if (bytes.length > 12_000_000) throw new Error("ניתן להעלות קובץ עד 12 מגה.");
  const sheets = /\.csv$/i.test(filename)
    ? [",", ";", "\t"].map((separator) => ({
        rows: () =>
          csvRows(
            new TextDecoder().decode(bytes).replace(/^\uFEFF/, ""),
            separator,
          ),
      }))
    : readExcelWorkbook(bytes).sheets;
  const normalize = (v: unknown) =>
    String(v ?? "")
      .replace(/[״"'׳]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  const labels = [
    "היקף כספי נטו",
    "סהכ הקמה נטו",
    "סהכ ביצוע לפני מעמ",
    "סהכ חוזה לפני מעמ",
    "סהכ לפני מעמ",
  ];
  const candidates: number[] = [];
  for (const sheet of sheets) {
    for (const row of sheet.rows()) {
      const cells = Object.values(row);
      const label = cells.findIndex((value) =>
        labels.includes(normalize(value)),
      );
      if (label < 0) continue;
      const values = cells
        .filter((_, index) => index !== label)
        .map((value) => String(value).replace(/[₪,\s]/g, ""))
        .filter((value) => /^\d+(\.\d+)?$/.test(value))
        .map(Number)
        .filter(Number.isFinite);
      if (values.length === 1) candidates.push(values[0]);
    }
  }
  if (candidates.length === 1) return candidates[0];
  if (candidates.length > 1)
    throw new Error(
      "נמצאו כמה סכומי נטו. יש להעלות ריכוז עם שורת סה״כ הקמה נטו אחת.",
    );
  throw new Error(
    "לא זוהה סה״כ נטו חד־משמעי. יש להעלות XLSX/CSV עם שורה ״היקף כספי נטו״ ובתא הצמוד סכום הקמה לפני מע״מ, ללא יועצים ותכנון.",
  );
}
