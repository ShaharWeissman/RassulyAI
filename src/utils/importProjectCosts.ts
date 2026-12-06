import { strFromU8, unzipSync } from "fflate";
import type { CostVarianceItem, ProjectCost, CostWorkbook } from "../types";

type CellValue = string | number;
type Row = Record<string, CellValue>;
export type ProjectCostImport = {
  costs: ProjectCost[];
  items: CostVarianceItem[];
  skipped: number;
  hasVarianceSheet: boolean;
  hasSummarySheet: boolean;
  hasPlanningSheet: boolean;
  workbook: CostWorkbook;
};

const nodes = (root: Document | Element, name: string) =>
  Array.from(root.getElementsByTagNameNS("*", name));
const text = (value: CellValue | undefined) => String(value ?? "").trim();
const normalized = (value: CellValue | undefined) =>
  text(value)
    .replace(/[״"'׳]/g, "")
    .replace(/[–—-]/g, " ")
    .replace(/\s+/g, " ")
    .toLowerCase();
const number = (value: CellValue | undefined) => {
  if (typeof value === "number")
    return Number.isFinite(value) ? value : undefined;
  const raw = text(value).replace(/[₪,\s]/g, "");
  return /^[-+]?\d+(\.\d+)?$/.test(raw) ? Number(raw) : undefined;
};
const header = (row: Row, names: string[]) =>
  Object.keys(row).find((key) => names.includes(normalized(row[key])));

export function readExcelWorkbook(bytes: Uint8Array) {
  if (bytes.byteLength > 12_000_000)
    throw new Error("אפשר לבחור קובץ Excel בגודל עד 12 מגה.");
  let size = 0;
  const files = unzipSync(bytes, {
    filter: (file) => {
      if (
        !/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(
          file.name,
        )
      )
        return false;
      size += file.originalSize;
      if (size > 30_000_000)
        throw new Error("גיליונות הקובץ גדולים מדי לייבוא.");
      return true;
    },
  });
  function xml(path: string) {
    if (!files[path]) throw new Error("מבנה קובץ ה־Excel אינו נתמך.");
    const doc = new DOMParser().parseFromString(
      strFromU8(files[path]),
      "application/xml",
    );
    if (doc.querySelector("parsererror"))
      throw new Error("לא ניתן לקרוא את גיליונות ה־Excel.");
    return doc;
  }
  const workbook = xml("xl/workbook.xml");
  const relationships = nodes(
    xml("xl/_rels/workbook.xml.rels"),
    "Relationship",
  );
  const shared = files["xl/sharedStrings.xml"]
    ? nodes(xml("xl/sharedStrings.xml"), "si").map((item) =>
        nodes(item, "t")
          .map((t) => t.textContent)
          .join(""),
      )
    : [];
  const sheets = nodes(workbook, "sheet");
  function rowsFor(sheet: Element | undefined) {
    if (!sheet) return [];
    const id = sheet.getAttribute("r:id");
    const path = relationships
      .find((rel) => rel.getAttribute("Id") === id)
      ?.getAttribute("Target");
    if (!path) return [];
    const doc = xml(path.startsWith("/") ? path.slice(1) : `xl/${path}`);
    return nodes(doc, "row").map((row) => {
      const values: Row = {};
      for (const cell of nodes(row, "c")) {
        const column = cell.getAttribute("r")?.match(/^[A-Z]+/)?.[0];
        if (!column) continue;
        const type = cell.getAttribute("t");
        const value = nodes(cell, "v")[0]?.textContent;
        if (type === "s" && value != null)
          values[column] = shared[Number(value)] ?? "";
        else if (type === "inlineStr")
          values[column] = nodes(cell, "t")
            .map((t) => t.textContent)
            .join("");
        else if (type === "str" && value != null) values[column] = value;
        else if (
          (!type || type === "n") &&
          value != null &&
          value.trim() !== "" &&
          Number.isFinite(Number(value))
        )
          values[column] = Number(value);
      }
      return values;
    });
  }
  return {
    sheets: sheets.map((sheet) => ({
      name: normalized(sheet.getAttribute("name") ?? ""),
      rows: () => rowsFor(sheet),
    })),
    date1904: ["1", "true"].includes(
      nodes(workbook, "workbookPr")[0]?.getAttribute("date1904") ?? "",
    ),
  };
}

export function readProjectCosts(
  bytes: Uint8Array,
  projectId: string,
  filename = "קובץ עלויות.xlsx",
): ProjectCostImport {
  const { sheets } = readExcelWorkbook(bytes);
  const rowsFor = (names: string[]) =>
    sheets.find((sheet) => names.includes(sheet.name))?.rows() ?? [];
  const costs: ProjectCost[] = [];
  const items: CostVarianceItem[] = [];
  let skipped = 0;
  const workbook: CostWorkbook = {
    filename,
    imported_at: new Date().toISOString(),
    consultants: [],
    additional_costs: [],
    consultants_total: null,
    variance_total: null,
    fees: null,
    vat_rate: null,
    approved_budget: null,
    source_before_vat: null,
    source_vat: null,
    source_including_vat: null,
  };
  const summary = rowsFor(["ריכוז"]);
  const summaryStart = summary.findIndex(
    (row) =>
      header(row, ["סעיף", "פרק"]) &&
      header(row, ["הצעת מחיר", "סכום חוזי", "עלות (₪)", "עלות"]),
  );
  if (summaryStart >= 0) {
    const headings = summary[summaryStart];
    const chapterCol = header(headings, ["סעיף", "פרק"])!;
    const priceCol = header(headings, [
      "הצעת מחיר",
      "סכום חוזי",
      "עלות (₪)",
      "עלות",
    ])!;
    const noteCol = header(headings, ["הערות", "הערה"]);
    for (const row of summary.slice(summaryStart + 1)) {
      const chapter = text(row[chapterCol]);
      if (/^(סהכ|סך הכל)/.test(normalized(chapter))) break;
      const contractual = number(row[priceCol]);
      if (chapter && contractual == null) {
        throw new Error(
          `חסר סכום שמור לפרק ״${chapter}״. חשב ושמור את האקסל לפני הייבוא.`,
        );
      }
      if (chapter && contractual != null)
        costs.push({
          id: crypto.randomUUID(),
          project_id: projectId,
          chapter,
          contractual,
          approved: 0,
          actual: 0,
          exceptions: 0,
          data_source: "import",
          note: text(row[noteCol ?? ""]) || "מתוך גיליון ריכוז",
        });
    }
  }
  // Read the summary labels only in the owning column, never the detail totals below.
  if (summaryStart >= 0) {
    const headings = summary[summaryStart];
    const labelCol = header(headings, ["סעיף", "פרק"])!;
    const amountCol = header(headings, [
      "הצעת מחיר",
      "סכום חוזי",
      "עלות (₪)",
      "עלות",
    ])!;
    let contractTotalSeen = false;
    let summaryTotalSeen = false;
    for (const row of summary.slice(summaryStart + 1)) {
      const label = normalized(row[labelCol]).replace(/:$/, "");
      if (label === "סעיף" || label === "תיאור") break;
      const value = number(row[amountCol]) ?? null;
      if (
        contractTotalSeen &&
        !summaryTotalSeen &&
        label &&
        value !== null &&
        ![
          "תכנון",
          "תכנון ויועצים",
          "יועצים",
          "פלוס מינוס",
          "אגרות",
          "שיעור מעמ",
          "סהכ ללא מעמ",
          "סהכ כולל מעמ",
          "מעמ",
        ].includes(label) &&
        !/^(סהכ|סך הכל)/.test(label)
      )
        workbook.additional_costs.push({
          label: text(row[labelCol]),
          amount: value,
        });
      if (/^(סהכ|סך הכל)/.test(label) && !contractTotalSeen)
        contractTotalSeen = true;
      if (["תכנון", "תכנון ויועצים", "יועצים"].includes(label))
        workbook.consultants_total = value;
      if (label === "פלוס מינוס") workbook.variance_total = value;
      if (label === "אגרות") workbook.fees = value;
      if (label === "שיעור מעמ") workbook.vat_rate = value;
      if (label === "סהכ ללא מעמ") {
        workbook.source_before_vat = value;
        summaryTotalSeen = true;
      }
      if (label === "מעמ") workbook.source_vat = value;
      if (label === "סהכ כולל מעמ") workbook.source_including_vat = value;
      const budgetKey = Object.keys(row).find((key) =>
        ["סכום מאושר (תקציב)", "סכום מתוקצב"].includes(normalized(row[key])),
      );
      if (budgetKey) {
        const keys = Object.keys(headings);
        const next = keys.filter((key) => key > budgetKey).sort()[0];
        workbook.approved_budget = number(row[next ?? ""]) ?? null;
      }
    }
    if (
      workbook.vat_rate === null &&
      workbook.source_before_vat &&
      workbook.source_vat !== null
    )
      workbook.vat_rate =
        Math.round((workbook.source_vat / workbook.source_before_vat) * 1e8) /
        1e8;
  }
  const planning = rowsFor(["תכנון", "יועצים", "תכנון ויועצים"]);
  const planningStart = planning.findIndex(
    (row) =>
      header(row, ["יועץ"]) &&
      header(row, [
        "שכט לפי היקף חוזה",
        "שכט נדרש לפי",
        "שכר טרחה",
        "עלות",
        "סכום",
      ]),
  );
  if (planningStart >= 0) {
    const headings = planning[planningStart];
    const nameCol = header(headings, ["יועץ"])!;
    const amountCol = header(headings, [
      "שכט לפי היקף חוזה",
      "שכט נדרש לפי",
      "שכר טרחה",
      "עלות",
      "סכום",
    ])!;
    const orderCol = header(headings, [
      "מס הזמנה",
      "מספר הזמנה",
      "מס הזמנה / הסכם",
    ]);
    const rateCol = header(headings, [
      "אחוז שכט נטו לפי תחשיב ההזמנה",
      "אחוז שכט",
    ]);
    const basisCol = header(headings, ["היקף עבודות לפי חוזה", "היקף עבודות"]);
    const paidCol = header(headings, ["שולם"]);
    const balanceCol = header(headings, ["יתרת הזמנה"]);
    const forecastCol = header(headings, [
      "סהכ צפי תשלומים שנותרו לפי היקף ופלוס מינוס",
    ]);
    const gapCol = header(headings, ["חוסר/עודף בהזמנה"]);
    const noteCol = header(headings, ["הערות"]);
    for (const row of planning.slice(planningStart + 1)) {
      const name = text(row[nameCol]);
      if (/^(סהכ|סך הכל)/.test(normalized(name))) break;
      if (!name) continue;
      const amount = number(row[amountCol]);
      if (amount == null)
        throw new Error(
          `חסר סכום שמור ליועץ ״${name}״. חשב ושמור את האקסל לפני הייבוא.`,
        );
      workbook.consultants.push({
        id: crypto.randomUUID(),
        name,
        order: text(row[orderCol ?? ""]),
        rate: number(row[rateCol ?? ""]) ?? null,
        basis: number(row[basisCol ?? ""]) ?? null,
        amount,
        rate_label: text(row[rateCol ?? ""]),
        paid: number(row[paidCol ?? ""]) ?? null,
        balance: number(row[balanceCol ?? ""]) ?? null,
        forecast: number(row[forecastCol ?? ""]) ?? null,
        gap: number(row[gapCol ?? ""]) ?? null,
        note: text(row[noteCol ?? ""]),
      });
    }
    workbook.consultants_total ??= workbook.consultants.reduce(
      (sum, row) => sum + row.amount,
      0,
    );
  }
  const variance = rowsFor(["פלוס מינוס", "פלוס מינוס קבלן"]);
  const varianceStart = variance.findIndex(
    (row) =>
      header(row, ["תאור העבודה", "תיאור העבודה"]) && header(row, ["עלות"]),
  );
  if (varianceStart >= 0) {
    const headings = variance[varianceStart];
    const descriptionCol = header(headings, ["תאור העבודה", "תיאור העבודה"])!;
    const costCol = header(headings, ["עלות"])!;
    const updatedCol = header(headings, ["עלות מעודכנת"]);
    const codeCol = header(headings, ["מספר סעיף/חריג", "מספר סעיף / חריג"]);
    const noteCol = header(headings, ["הערות", "הערה"]);
    const approvalCol = header(headings, [
      "אישור מזמין",
      "סטטוס אישור מזמין",
      "אושר על ידי מזמין",
    ]);
    let chapter = "";
    for (const row of variance.slice(varianceStart + 1)) {
      const description = text(row[descriptionCol]);
      if (normalized(description) === "סהכ פלוס מינוס") break;
      if (!description || /^(סהכ|סך הכל)/.test(normalized(description)))
        continue;
      const code = text(row[codeCol ?? ""]);
      const amount = number(row[updatedCol ?? ""]) ?? number(row[costCol]);
      const note = text(row[noteCol ?? ""]);
      if (
        amount == null &&
        !code &&
        !note &&
        [
          "בינוי וכללי",
          "אינסטלציה",
          "חשמל",
          "מיזוג אוויר",
          "תקשורת",
          "גילוי אש ועשן",
          ...costs.map((cost) => normalized(cost.chapter)),
        ].includes(normalized(description))
      ) {
        chapter = description;
        continue;
      }
      if (amount == null && !code && !note) {
        skipped++;
        continue;
      }
      const status = normalized(row[approvalCol ?? ""]);
      items.push({
        id: crypto.randomUUID(),
        code,
        chapter,
        description,
        amount: amount ?? null,
        note: [note, amount == null ? text(row[costCol]) || "טרם תומחר" : ""]
          .filter(Boolean)
          .join(" · "),
        approval: ["אושר", "כן", "v"].includes(status)
          ? "אושר"
          : ["לא אושר", "לא", "נדחה"].includes(status)
            ? "לא אושר"
            : "ממתין לאישור",
      });
    }
  }
  if (!costs.length && !items.length)
    throw new Error(
      "לא נמצאו שורות לייבוא. בחר קובץ XLSX עם גיליון ״ריכוז״ או ״פלוס מינוס״ בתבנית המעקב.",
    );
  return {
    costs,
    items,
    skipped,
    hasSummarySheet: summaryStart >= 0,
    hasPlanningSheet: planningStart >= 0,
    hasVarianceSheet: sheets.some((sheet) =>
      ["פלוס מינוס", "פלוס מינוס קבלן"].includes(sheet.name),
    ),
    workbook,
  };
}
