import { useRef, useState } from "react";
import type { ContractorInvoice } from "../../types";
import { Field, Icon, Modal, Table } from "../ui";
import { costMoney } from "../../utils/projectCostTotals";
import { importContractorInvoice } from "../../utils/importContractorInvoice";
import { downloadExcel, workbookBytes } from "../../utils/excel";
export default function ContractorInvoices({
  invoices,
  onSave,
  readOnly = false,
}: {
  invoices: ContractorInvoice[];
  onSave: (invoices: ContractorInvoice[]) => void;
  readOnly?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<ContractorInvoice>();
  const [selected, setSelected] = useState<ContractorInvoice>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [financialEdit, setFinancialEdit] = useState<ContractorInvoice>();
  const invoice = preview ?? selected ?? invoices.at(-1);
  const total =
    invoice?.chapters.reduce((sum, row) => sum + row.amount, 0) ?? null;
  const declared = invoice?.declared_total ?? null;
  return (
    <section className="panel padded">
      <div className="section-heading">
        <div>
          <h2>חשבונות קבלן</h2>
          <p className="muted">
            סיכום לפי פרקים וסה״כ החשבון — ללא הוספה כפולה לעלות הפרויקט
          </p>
        </div>
        <button
          disabled={readOnly || busy}
          onClick={() => input.current?.click()}
        >
          <Icon name="file" size={16} /> העלאת חשבון קבלן
        </button>
        <input
          hidden
          ref={input}
          type="file"
          accept=".xlsx,.csv"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            setBusy(true);
            setError("");
            try {
              if (!/\.(xlsx|csv)$/i.test(file.name) || file.size > 12000000)
                throw new Error("בחר XLSX או CSV עד 12 מגה.");
              setPreview(
                importContractorInvoice(
                  new Uint8Array(await file.arrayBuffer()),
                  file.name,
                ),
              );
            } catch (reason) {
              setError(
                reason instanceof Error
                  ? reason.message
                  : "לא ניתן לקרוא את החשבון.",
              );
            } finally {
              setBusy(false);
              event.target.value = "";
            }
          }}
        />
      </div>
      <p className="muted">
        יבוא מחשבון טבלאי XLSX/CSV עם עמודות פרק וסכום. הסכומים מוצגים כפי
        שנמסרו בקובץ; יש לוודא אם הם כוללים מע״מ.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!!invoices.length && (
        <Field label="בחירת חשבון">
          <select
            value={invoice?.id ?? ""}
            onChange={(event) =>
              setSelected(
                invoices.find((item) => item.id === event.target.value),
              )
            }
          >
            {invoices.map((item) => (
              <option key={item.id} value={item.id}>
                {item.number || item.filename}
                {item.date ? " · " + item.date : ""}
              </option>
            ))}
          </select>
        </Field>
      )}
      {invoice ? (
        <>
          <div className="cost-summary">
            <div>
              <span>סה״כ לפי פרקים</span>
              <strong>{costMoney(total)}</strong>
            </div>
            <div>
              <span>סה״כ לפי החשבון</span>
              <strong>{costMoney(declared)}</strong>
            </div>
            <div>
              <span>הפרש לבדיקה</span>
              <strong>
                {costMoney(
                  declared !== null && total !== null ? declared - total : null,
                )}
              </strong>
            </div>
          </div>
          {declared !== null &&
            total !== null &&
            Math.abs(total - declared) > 0.01 && (
              <p className="notice">
                סיכום הפרקים שונה מסה״כ החשבון. יש לבדוק מע״מ, קיזוזים ורכיבים
                נוספים לפני אישור.
              </p>
            )}
          <Table caption="סכומי חשבון לפי פרקים" headers={["פרק", "סכום"]}>
            {invoice.chapters.map((row) => (
              <tr key={row.chapter}>
                <th scope="row">{row.chapter}</th>
                <td>{costMoney(row.amount)}</td>
              </tr>
            ))}
          </Table>
          <button disabled={readOnly} onClick={() => setFinancialEdit(invoice)}>
            הגדרת חשבון מצטבר נטו
          </button>
          <p className="muted">
            {invoice.basis === "cumulative" && invoice.net_total != null
              ? "חשבון מצטבר · נטו לביצוע: " + costMoney(invoice.net_total)
              : "טרם הוגדר חשבון מצטבר נטו לחישוב היתרה בסטטוס הפרויקט."}
          </p>
          <button
            onClick={() =>
              downloadExcel(
                workbookBytes([
                  {
                    name: "חשבון קבלן",
                    headerRow: 1,
                    widths: [40, 25],
                    rows: [
                      [{ value: "פרק" }, { value: "סכום" }],
                      ...invoice.chapters.map((row) => [
                        { value: row.chapter },
                        { value: row.amount },
                      ]),
                      [{ value: "סה״כ פרקים" }, { value: total }],
                      [{ value: "סה״כ חשבון" }, { value: declared }],
                    ],
                  },
                ]),
                "חשבון-" + (invoice.number || invoice.filename),
              )
            }
          >
            ייצוא לאקסל
          </button>
        </>
      ) : (
        <p className="muted">טרם הועלו חשבונות קבלן לפרויקט.</p>
      )}
      {preview && (
        <Modal
          title="בדיקת יבוא חשבון קבלן"
          onClose={() => setPreview(undefined)}
        >
          <p>{preview.filename}</p>
          <p>
            {preview.chapters.length} פרקים · סה״כ פרקים {costMoney(total)}
          </p>
          <p>סה״כ לפי החשבון {costMoney(preview.declared_total)}</p>
          <div className="form-grid">
            <Field label="מספר חשבון">
              <input
                value={preview.number}
                maxLength={100}
                onChange={(event) =>
                  setPreview({ ...preview, number: event.target.value })
                }
              />
            </Field>
            <Field label="תאריך חשבון">
              <input
                type="date"
                value={preview.date}
                onChange={(event) =>
                  setPreview({ ...preview, date: event.target.value })
                }
              />
            </Field>
          </div>
          <div className="form-actions">
            <button
              className="primary"
              disabled={readOnly}
              onClick={() => {
                onSave([...invoices, preview]);
                setSelected(preview);
                setPreview(undefined);
              }}
            >
              אישור ושמירת החשבון
            </button>
            <button onClick={() => setPreview(undefined)}>ביטול</button>
          </div>
        </Modal>
      )}
      {financialEdit && (
        <Modal
          title="נתוני החשבון לחישוב יתרה לביצוע"
          onClose={() => setFinancialEdit(undefined)}
        >
          <form
            className="form-grid"
            onSubmit={(event) => {
              event.preventDefault();
              if (
                readOnly ||
                financialEdit.net_total == null ||
                !Number.isFinite(financialEdit.net_total)
              )
                return;
              onSave(
                invoices.map((item) =>
                  item.id === financialEdit.id ? financialEdit : item,
                ),
              );
              setSelected(financialEdit);
              setFinancialEdit(undefined);
            }}
          >
            <p className="full">
              {financialEdit.number || financialEdit.filename} · יש להזין סכום
              מצטבר מאושר לפני מע״מ. אין לחבר סכומים מצטברים מחשבונות שונים.
            </p>
            <Field label="סוג חשבון">
              <select
                required
                value={financialEdit.basis ?? ""}
                onChange={(event) =>
                  setFinancialEdit({
                    ...financialEdit,
                    basis: event.target.value as "cumulative" | "period",
                  })
                }
              >
                <option value="">בחירה</option>
                <option value="cumulative">מצטבר</option>
                <option value="period">תקופתי — אינו משמש לחישוב היתרה</option>
              </select>
            </Field>
            <Field label="סה״כ נטו לפני מע״מ">
              <input
                required
                min="0"
                step="0.01"
                type="number"
                value={financialEdit.net_total ?? ""}
                onChange={(event) =>
                  setFinancialEdit({
                    ...financialEdit,
                    net_total:
                      event.target.value === ""
                        ? null
                        : Number(event.target.value),
                  })
                }
              />
            </Field>
            <Field label="תאריך החשבון">
              <input
                required
                type="date"
                value={financialEdit.date}
                onChange={(event) =>
                  setFinancialEdit({
                    ...financialEdit,
                    date: event.target.value,
                  })
                }
              />
            </Field>
            <div className="full form-actions">
              <button className="primary" disabled={readOnly}>
                אישור ושמירה
              </button>
              <button type="button" onClick={() => setFinancialEdit(undefined)}>
                ביטול
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
