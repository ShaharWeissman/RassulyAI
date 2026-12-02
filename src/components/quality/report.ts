import type { Project, QualityReport } from "../../types";

const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export function reportText(project: Project, report: QualityReport) {
  const responsible =
    report.responsibility === "unknown"
      ? "______"
      : report.contractor ||
        (report.responsibility === "contractor" ? "הקבלן המבצע" : "______");
  const findings = report.findings.filter(
    (item) => item.selected && item.text.trim(),
  );
  const actions = report.actions.filter(
    (item) => item.selected && item.text.trim(),
  );
  return [
    "דוח ליקוי",
    project.name,
    `תאריך הסיור: ${report.date}`,
    `מיקום: ${report.location || "—"}`,
    `גורם אחראי: ${responsible}`,
    findings.some((item) => item.safety)
      ? "מפגע בטיחות אפשרי — נדרשת בדיקה בשטח ללא דיחוי."
      : "",
    "",
    "ממצאים",
    ...findings.map((item) => {
      const index = report.photos.findIndex(
        (photo) => photo.id === item.photoId,
      );
      return `${index >= 0 ? `תמונה ${index + 1} – ` : ""}${item.text}`;
    }),
    "",
    "פעולות נדרשות",
    `${responsible} נדרש לתקן את הליקויים שפורטו.`,
    ...actions.map((item) => `• ${item.text}`),
    ...(report.instruction.trim()
      ? ["", "דרישת המפקח", report.instruction]
      : []),
    "",
    "מועד לביצוע: תוך ______ ימים ממועד קבלת הדוח.",
  ]
    .filter((line) => line !== undefined)
    .join("\n");
}

export function printQualityReport(project: Project, report: QualityReport) {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;width:1px;height:1px;bottom:0;border:0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  const root = location.origin;
  doc.open();
  doc.write(`<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><title>דוח ליקוי</title>
  <style>@page{size:A4;margin:14mm}body{font:12pt Arial;color:#172321}header img,footer img{width:100%}header p{font-size:9pt}pre{font:inherit;white-space:pre-wrap;line-height:1.65}figure{break-inside:avoid;margin:20px 0}figure img{max-width:100%;max-height:190mm;object-fit:contain}footer{margin-top:24px}</style>
  </head><body><header><img src="${root}/quality/rassuly_header.png"><p>טל׳ 08-6322891 · admin@rassuly-eng.co.il · www.rassuly-eng.co.il<br>מודיעין מכבים רעות — המעיין 2, בניין אטריום · ירושלים — קמפוס עין כרם</p></header>
  <pre>${escape(reportText(project, report))}</pre>
  ${report.photos.map((photo, index) => (/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(photo.data) ? `<figure><img src="${photo.data}"><figcaption>תמונה ${index + 1}</figcaption></figure>` : "")).join("")}
  <footer><img src="${root}/quality/rassuly_footer.png"></footer></body></html>`);
  doc.close();
  const cleanup = () => frame.remove();
  void Promise.all(
    Array.from(doc.images, (image) => image.decode().catch(() => undefined)),
  )
    .then(() => {
      frame.contentWindow?.addEventListener("afterprint", cleanup, {
        once: true,
      });
      frame.contentWindow?.print();
    })
    .catch(cleanup);
  setTimeout(cleanup, 120000);
}
