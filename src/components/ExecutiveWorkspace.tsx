import { useEffect, useRef, useState } from "react";
import type { ExecutiveRow, ExecutiveSort } from "../utils/executiveOffice";
import { executiveStats, uniqueExecutiveRows } from "../utils/executiveOffice";
import { costMoney } from "../utils/projectCostTotals";
import {
  statusDate,
  statusResponses,
  statusSolutions,
} from "../utils/officeStatus";
import { useExecutivePreference } from "../hooks/useExecutivePreference";

type Group = { owner: ExecutiveRow["owner"]; rows: ExecutiveRow[] };
type Notice = { error: boolean; text: string };
interface Props {
  groups: Group[];
  isOpen: (id: string) => boolean;
  toggleGroup: (id: string) => void;
  compact: boolean;
  sort: { key: ExecutiveSort; asc: boolean };
  onSort: (key: ExecutiveSort) => void;
  drafts: Record<string, { id: string; text: string }>;
  onDraft: (id: string, text: string) => void;
  saving: Record<string, boolean>;
  messages: Record<string, Notice>;
  onSave: (row: ExecutiveRow) => Promise<void>;
  loading: boolean;
}
const updated = (row: ExecutiveRow) =>
  row.status.report_updated_at ?? row.status.updated_at;
const preview = (text: string) => text.replace(/\s+/g, " ").trim();
const notesNewest = (row: ExecutiveRow) =>
  [...row.notes]
    .reverse()
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
const reportFacts = (line: string) =>
  line
    .split(/(\b\d{1,2}[./]\d{1,2}[./]\d{2,4}\b|₪\s*[\d,.]+|[\d,.]+\s*₪)/g)
    .map((part, index) =>
      index % 2 ? (
        <bdi className="exec-fact" key={index}>
          {part}
        </bdi>
      ) : (
        part
      ),
    );

/** Format only existing text; do not rewrite or infer headings or conclusions. */
export function ExecutiveReport({ text }: { text: string }) {
  if (!text.trim()) return <p className="muted">טרם הוזן דיווח.</p>;
  return (
    <div className="exec-report">
      {text.split(/\r?\n/).map((line, index) => {
        if (!line.trim()) return null;
        const heading =
          line.trim().length < 90 &&
          /^(?:סטטוס ביצוע|כללי|חשבון סופי|סטטוס טיפול)(?:\s*[:–—-].*)?$/.test(
            line.trim(),
          );
        const numbered = /^\s*(\d+[.)]|[-•])\s+/.test(line);
        return heading ? (
          <h4 key={index}>{reportFacts(line)}</h4>
        ) : (
          <p key={index} className={numbered ? "exec-report-item" : ""}>
            {reportFacts(line)}
          </p>
        );
      })}
    </div>
  );
}

export default function ExecutiveWorkspace(props: Props) {
  const { groups, compact, drafts, messages, saving } = props;
  const [selectedKey, setSelectedKey] = useState("");
  const [editorKey, setEditorKey] = useState("");
  const [width, setWidth] = useExecutivePreference("navigator-width", 33);
  const [collapsedHeader, setCollapsedHeader] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const navigator = useRef<HTMLDivElement>(null);
  const fullScroll = useRef(0);
  const [lastSelectedKey, setLastSelectedKey] = useState("");
  const reader = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const returnFocus = useRef<HTMLButtonElement | null>(null);
  const scrollPositions = useRef<Record<string, number>>({});
  const rows = groups.flatMap((group) => group.rows);
  // A filtered-out selection is suspended, never substituted with another project.
  const selected = rows.find((row) => row.key === selectedKey);
  const selectedIndex = rows.findIndex((row) => row.key === selectedKey);
  const editing = !!selected && editorKey === selected.key;
  const select = (
    row: ExecutiveRow,
    comment = false,
    origin?: HTMLButtonElement,
  ) => {
    if (!selected && navigator.current)
      fullScroll.current = navigator.current.scrollTop;
    if (reader.current && selectedKey)
      scrollPositions.current[selectedKey] = reader.current.scrollTop;
    if (origin) returnFocus.current = origin;
    setSelectedKey(row.key);
    setLastSelectedKey(row.key);
    setEditorKey(comment ? row.key : "");
  };
  const close = () => {
    if (reader.current)
      scrollPositions.current[selectedKey] = reader.current.scrollTop;
    setSelectedKey("");
    setEditorKey("");
    requestAnimationFrame(() => {
      if (navigator.current) navigator.current.scrollTop = fullScroll.current;
      returnFocus.current?.focus({ preventScroll: true });
    });
  };
  useEffect(() => {
    if (reader.current)
      reader.current.scrollTop = scrollPositions.current[selectedKey] ?? 0;
    setCollapsedHeader((scrollPositions.current[selectedKey] ?? 0) > 48);
  }, [selectedKey]);
  useEffect(() => {
    if (editing) editor.current?.focus({ preventScroll: true });
  }, [editing, selectedKey]);
  useEffect(() => {
    if (!selected) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      setSelectedKey("");
      setEditorKey("");
      if (navigator.current) navigator.current.scrollTop = fullScroll.current;
      returnFocus.current?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [selected]);
  const resize = (clientX: number) => {
    const bounds = frame.current?.getBoundingClientRect();
    if (bounds)
      setWidth(
        Math.max(
          25,
          Math.min(45, ((bounds.right - clientX) / bounds.width) * 100),
        ),
      );
  };
  const columns: { key: ExecutiveSort; label: string }[] = [
    { key: "name", label: "פרויקט / מזמין" },
    { key: "status", label: "סטטוס כללי" },
    { key: "due", label: "יעד" },
    { key: "scope", label: "היקף נטו" },
    { key: "remaining", label: "יתרה לביצוע" },
    { key: "updated", label: "עדכון" },
  ];
  return (
    <div
      ref={frame}
      className={`exec-workspace ${selected ? "has-selection" : ""}`}
      style={{ "--navigator-width": `${width}%` } as React.CSSProperties}
    >
      <div
        ref={navigator}
        className="exec-navigator"
        aria-label="מנהלי פרויקטים ופרויקטים"
        aria-busy={props.loading}
        onKeyDown={(event) => {
          if (
            !["ArrowDown", "ArrowUp"].includes(event.key) ||
            !(event.target instanceof HTMLButtonElement)
          )
            return;
          const buttons = [
            ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
              ".exec-group-heading, .exec-group-reveal.is-open .exec-project-select",
            ),
          ];
          const index = buttons.indexOf(event.target);
          if (index < 0) return;
          event.preventDefault();
          buttons[
            Math.max(
              0,
              Math.min(
                buttons.length - 1,
                index + (event.key === "ArrowDown" ? 1 : -1),
              ),
            )
          ]?.focus();
        }}
      >
        {props.loading && !groups.length && (
          <div
            className="exec-skeleton"
            role="status"
            aria-label="טוען פרויקטים"
          >
            {[0, 1, 2, 3].map((i) => (
              <div key={i} />
            ))}
          </div>
        )}
        {groups.map((group) => {
          const open = props.isOpen(group.owner.id);
          const summary = executiveStats(group.rows);
          const financial = [...summary.financial];
          const last = group.rows.map(updated).filter(Boolean).sort().at(-1);
          const activeRows = uniqueExecutiveRows(group.rows).filter(
            (row) => row.project.status === "פעיל",
          );
          const remainingGroups = new Map<string, number>();
          for (const row of activeRows)
            if (row.remaining !== null)
              remainingGroups.set(
                row.basis,
                (remainingGroups.get(row.basis) ?? 0) + row.remaining,
              );
          const remainingTotals = [...remainingGroups];
          const missingRemaining = activeRows.filter(
            (row) => row.remaining === null,
          ).length;
          return (
            <section className="exec-group" key={group.owner.id}>
              <button
                className="exec-group-heading"
                aria-expanded={open}
                aria-controls={`exec-group-${group.owner.id}`}
                onClick={() => props.toggleGroup(group.owner.id)}
              >
                <span
                  className={`exec-chevron ${open ? "is-open" : ""}`}
                  aria-hidden="true"
                >
                  ‹
                </span>
                <span className="exec-avatar" aria-hidden="true">
                  {group.owner.name
                    .split(/\s+/)
                    .map((word) => word[0])
                    .slice(0, 2)
                    .join("")}
                </span>
                <strong>
                  {group.owner.name}
                  <small>
                    {group.rows.length} פרויקטים · {summary.active} פעילים
                  </small>
                </strong>
                <span
                  className="exec-group-scope"
                  title={financial
                    .map(
                      ([basis, value]) =>
                        `${basis}: ${costMoney(value.amount)}`,
                    )
                    .join("\n")}
                >
                  <small>היקף כספי</small>
                  {financial.length === 1
                    ? costMoney(financial[0][1].amount)
                    : financial.length
                      ? `${financial.length} בסיסי חישוב`
                      : "לא הוזן"}
                </span>
                <span
                  className="exec-group-remaining"
                  title={remainingTotals
                    .map(([basis, value]) => `${basis}: ${costMoney(value)}`)
                    .join("\n")}
                >
                  <small>יתרה לביצוע</small>
                  {remainingTotals.length === 1
                    ? costMoney(remainingTotals[0][1])
                    : remainingTotals.length
                      ? `${remainingTotals.length} בסיסי חישוב`
                      : "לא הוזנה"}
                  {missingRemaining > 0 && (
                    <small>{missingRemaining} ללא יתרה</small>
                  )}
                </span>
                <span className={summary.blocked ? "has-blocker" : ""}>
                  {summary.blocked} עם חסם
                </span>
                <span>{summary.notes} הערות</span>
                <small className="exec-group-date">
                  עודכן {last ? statusDate(last) : "—"}
                </small>
              </button>
              <div
                id={`exec-group-${group.owner.id}`}
                className={`exec-group-reveal ${open ? "is-open" : ""}`}
                inert={!open}
              >
                <div className="exec-group-content">
                  <div className="exec-column-headings">
                    {columns.map((column) => (
                      <button
                        key={column.key}
                        onClick={() => props.onSort(column.key)}
                        aria-label={`מיון לפי ${column.label}`}
                      >
                        {column.label}
                        {props.sort.key === column.key
                          ? props.sort.asc
                            ? " ↑"
                            : " ↓"
                          : ""}
                      </button>
                    ))}
                    <span>התייחסות</span>
                  </div>
                  {group.rows.map((row, index) => (
                    <div
                      key={row.key}
                      className={`exec-project ${selectedKey === row.key || (!selectedKey && lastSelectedKey === row.key) ? "is-selected" : ""} ${compact ? "" : "is-roomy"}`}
                    >
                      <button
                        className="exec-project-select"
                        aria-pressed={selectedKey === row.key}
                        aria-controls="exec-detail"
                        onClick={(event) =>
                          select(row, false, event.currentTarget)
                        }
                      >
                        <span className="exec-project-name">
                          <small>
                            {String(index + 1).padStart(2, "0")} /{" "}
                            {row.project.client || "מזמין לא צוין"}
                          </small>
                          <strong>{row.project.name}</strong>
                        </span>
                        <span className="executive-status-tag">
                          {row.status.short_status || "לא הוזן"}
                        </span>
                        <span className={row.overdue ? "is-stale" : ""}>
                          {statusDate(row.status.stage_due_date)}
                        </span>
                        <span className="exec-project-money">
                          {costMoney(row.scope)}
                        </span>
                        <span className="exec-project-money">
                          {costMoney(row.remaining)}
                        </span>
                        <span className={row.stale ? "is-stale" : ""}>
                          {updated(row) ? statusDate(updated(row)) : "לא עודכן"}
                        </span>
                        <span className="exec-project-summary">
                          {row.blockers.length > 0 && (
                            <span className="exec-blocker-flag">
                              חסם · {preview(row.blockers.join(" · "))}
                            </span>
                          )}
                          <span>
                            {preview(row.status.detailed_status) ||
                              "טרם הוזן דיווח מפורט"}
                          </span>
                          {statusSolutions(row.status).trim() && (
                            <small>קיים פתרון מוצע</small>
                          )}
                        </span>
                      </button>
                      <button
                        className="exec-note-button"
                        aria-label={`התייחסות מנהל לפרויקט ${row.project.name}, ${row.notes.length} הערות`}
                        onClick={(event) =>
                          select(row, true, event.currentTarget)
                        }
                      >
                        <span aria-hidden="true">＋</span>
                        {row.notes.length
                          ? `${row.notes.length} הערות`
                          : "התייחסות"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          );
        })}
      </div>
      {selected && (
        <>
          <div
            className="exec-divider"
            role="separator"
            aria-label="שינוי רוחב חלונית הניווט"
            aria-orientation="vertical"
            aria-valuemin={25}
            aria-valuemax={45}
            aria-valuenow={Math.round(width)}
            tabIndex={0}
            onKeyDown={(event) => {
              if (
                ["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)
              ) {
                event.preventDefault();
                setWidth((value) =>
                  event.key === "Home"
                    ? 25
                    : event.key === "End"
                      ? 45
                      : Math.max(
                          25,
                          Math.min(
                            45,
                            value + (event.key === "ArrowLeft" ? 1 : -1),
                          ),
                        ),
                );
              }
            }}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              resize(event.clientX);
            }}
            onPointerMove={(event) => {
              if (event.currentTarget.hasPointerCapture(event.pointerId))
                resize(event.clientX);
            }}
            onPointerUp={(event) => {
              if (event.currentTarget.hasPointerCapture(event.pointerId))
                event.currentTarget.releasePointerCapture(event.pointerId);
            }}
          />
          <section
            className={`exec-reader ${collapsedHeader ? "header-collapsed" : ""}`}
            id="exec-detail"
            aria-label={`פירוט פרויקט ${selected.project.name}`}
          >
            <header className="exec-reader-heading">
              <div>
                <small>
                  {selected.owner.name} / {selected.project.client}
                </small>
                <h2>{selected.project.name}</h2>
                <div className="exec-reader-meta">
                  <span className="executive-status-tag">
                    {selected.status.short_status || "לא הוזן"}
                  </span>
                  <small>
                    עדכון הדיווח ·{" "}
                    {updated(selected)
                      ? statusDate(updated(selected))
                      : "לא עודכן"}
                  </small>
                </div>
              </div>
              <div className="exec-reader-actions">
                <button onClick={() => setEditorKey(selected.key)}>
                  התייחסות מנהל
                </button>
                <button
                  aria-label="הפרויקט הקודם"
                  disabled={selectedIndex <= 0}
                  onClick={() => select(rows[selectedIndex - 1])}
                >
                  →
                </button>
                <button
                  aria-label="הפרויקט הבא"
                  disabled={selectedIndex >= rows.length - 1}
                  onClick={() => select(rows[selectedIndex + 1])}
                >
                  ←
                </button>
                <button onClick={close} aria-label="סגירת הפירוט">
                  ✕
                </button>
              </div>
            </header>
            <div
              className="exec-reader-scroll"
              ref={reader}
              onScroll={(event) => {
                scrollPositions.current[selected.key] =
                  event.currentTarget.scrollTop;
                setCollapsedHeader(event.currentTarget.scrollTop > 48);
              }}
            >
              <div className="exec-reading-content" key={selected.key}>
                <dl className="exec-snapshot">
                  {[
                    [
                      "לו״ז לגמר השלב",
                      statusDate(selected.status.stage_due_date),
                      selected.status.schedule_notes,
                    ],
                    [
                      "היקף כספי נטו",
                      costMoney(selected.scope),
                      selected.status.budget_notes,
                    ],
                    ["יתרה לביצוע", costMoney(selected.remaining), ""],
                    [
                      "מקור ההיקף הכספי",
                      selected.status.budget_source || "לא צוין",
                      "",
                    ],
                  ].map(([label, value, note]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                      {note && <small>{note}</small>}
                    </div>
                  ))}
                </dl>
                {statusResponses(selected.status).length > 0 && (
                  <section className="exec-blockers">
                    <h3>בעיות, חסמים ופתרונות</h3>
                    {statusResponses(selected.status).map((response, index) => (
                      <div className="exec-blocker-pair" key={index}>
                        <div>
                          <h4>חסם {index + 1}</h4>
                          <p>{response.problem}</p>
                        </div>
                        <span aria-hidden="true">←</span>
                        <div>
                          <h4>פתרון מוצע</h4>
                          <p>{response.solution || "טרם שויך פתרון"}</p>
                        </div>
                      </div>
                    ))}
                    {!selected.status.blocker_responses &&
                      statusResponses(selected.status).length !== 1 &&
                      selected.status.proposed_solution && (
                        <p className="exec-source-text">
                          פתרון שנמסר ללא שיוך לחסם:{" "}
                          {statusSolutions(selected.status)}
                        </p>
                      )}
                  </section>
                )}
                <section className="exec-report-section">
                  <h3>דיווח מנהל הפרויקט</h3>
                  <ExecutiveReport text={selected.status.detailed_status} />
                </section>
                <dl className="exec-additional">
                  {[
                    ["שלב הפרויקט", selected.project.current_stage],
                    ["הגורם הנדרש לעדכן", selected.status.update_owner],
                    ["נושא קודם לטיפול מנהל", selected.status.manager_issue],
                    [
                      "נוסח פתרון קודם",
                      selected.status.legacy_proposed_solution,
                    ],
                    [
                      "פתרון מוצע",
                      !statusResponses(selected.status).length
                        ? selected.status.proposed_solution
                        : "",
                    ],
                  ]
                    .filter(([, value]) => !!value)
                    .map(([label, value]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                </dl>
                {selected.status.source.workbook && (
                  <small className="exec-provenance">
                    מקור: {selected.status.source.workbook} ·{" "}
                    {selected.status.source.sheet} · שורה{" "}
                    {selected.status.source.row}
                  </small>
                )}
                <section className="exec-comment-history">
                  <h3>התייחסויות מנהל · {selected.notes.length}</h3>
                  {notesNewest(selected).map((note) => (
                    <article key={note.id}>
                      <header>
                        <strong>{note.author_name || "כותב לא תועד"}</strong>
                        <time>
                          {note.created_at
                            ? statusDate(note.created_at)
                            : "מועד לא תועד"}
                        </time>
                      </header>
                      <p>{note.text}</p>
                    </article>
                  ))}
                  {!selected.notes.length && (
                    <p className="muted">טרם נכתבו התייחסויות.</p>
                  )}
                </section>
              </div>
            </div>
            <footer
              className={`exec-comment-bar ${editing ? "is-editing" : ""}`}
            >
              {editing ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void props.onSave(selected);
                  }}
                >
                  <label>
                    התייחסות מנהל חדשה
                    <textarea
                      ref={editor}
                      rows={3}
                      maxLength={6000}
                      value={drafts[selected.project.id]?.text ?? ""}
                      disabled={!!saving[selected.project.id]}
                      onChange={(event) =>
                        props.onDraft(selected.project.id, event.target.value)
                      }
                    />
                  </label>
                  <div>
                    <button
                      className="primary"
                      disabled={
                        !drafts[selected.project.id]?.text.trim() ||
                        !!saving[selected.project.id]
                      }
                    >
                      {saving[selected.project.id] ? "שומר…" : "שמירת התייחסות"}
                    </button>
                    <button type="button" onClick={() => setEditorKey("")}>
                      סגירה · הטיוטה נשמרת
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  className="exec-comment-toggle"
                  onClick={() => setEditorKey(selected.key)}
                >
                  <strong>＋ הוסף התייחסות מנהל</strong>
                  <span>
                    {drafts[selected.project.id]?.text.trim()
                      ? "קיימת טיוטה שטרם נשמרה"
                      : preview(notesNewest(selected)[0]?.text ?? "") ||
                        "התגובה תישמר בהיסטוריית הפרויקט"}
                  </span>
                </button>
              )}
              {messages[selected.project.id]?.text && (
                <p
                  key={messages[selected.project.id].text}
                  role={
                    messages[selected.project.id].error ? "alert" : "status"
                  }
                  className={
                    messages[selected.project.id].error
                      ? "error"
                      : "executive-saved"
                  }
                >
                  {messages[selected.project.id].text}
                </p>
              )}
            </footer>
          </section>
        </>
      )}
    </div>
  );
}
