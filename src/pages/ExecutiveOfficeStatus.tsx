import { Fragment, useEffect, useRef, useState } from "react";
import type {
  ExecutiveRow,
  ExecutiveWorkspace,
  ExecutiveFilters,
  ExecutiveSort,
} from "../utils/executiveOffice";
import {
  executiveRows,
  filterExecutiveRows,
  executiveStats,
  sortExecutiveRows,
  emptyExecutiveFilters,
  EXECUTIVE_STALE_DAYS,
} from "../utils/executiveOffice";
import {
  readExecutiveOffice,
  addExecutiveComment,
} from "../data/executiveOffice";
import { costMoney } from "../utils/projectCostTotals";
import {
  statusDate,
  statusResponses,
  statusSolutions,
} from "../utils/officeStatus";
import FileSkillAction from "../components/ui/FileSkillAction";
import "../styles/executive-office.css";
const textDate = (value: string) =>
  value
    ? new Intl.DateTimeFormat("he-IL", {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: "Asia/Jerusalem",
      }).format(new Date(value))
    : "טרם סונכרן";
const reportDate = (row: ExecutiveRow) =>
  row.status.report_updated_at ?? row.status.updated_at;
type Quick =
  | ""
  | "active"
  | "financial"
  | "blocked"
  | "stale"
  | "comments"
  | "overdue";
function MultiFilter({
  label,
  values,
  selected,
  onChange,
}: {
  label: string;
  values: { id: string; label: string }[];
  selected: string[];
  onChange: (value: string[]) => void;
}) {
  return (
    <details className="executive-multifilter">
      <summary>
        {label}
        {selected.length ? " · " + selected.length : ""}
      </summary>
      <div>
        {values.map((value) => (
          <label key={value.id}>
            <input
              type="checkbox"
              checked={selected.includes(value.id)}
              onChange={(event) =>
                onChange(
                  event.target.checked
                    ? [...selected, value.id]
                    : selected.filter((id) => id !== value.id),
                )
              }
            />
            {value.label || "לא צוין"}
          </label>
        ))}
        {!values.length && <p>אין ערכים</p>}
      </div>
    </details>
  );
}
export default function ExecutiveOfficeStatus() {
  const [workspaces, setWorkspaces] = useState<ExecutiveWorkspace[]>([]);
  const [synced, setSynced] = useState("");
  const [loading, setLoading] = useState(true),
    [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0);
  const [filters, setFilters] = useState<ExecutiveFilters>({
    ...emptyExecutiveFilters,
  });
  const [quick, setQuick] = useState<Quick>("");
  const [groupState, setGroupState] = useState<Record<string, boolean>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [compact, setCompact] = useState(true);
  const [sort, setSort] = useState<{ key: ExecutiveSort; asc: boolean }>({
    key: "name",
    asc: true,
  });
  const [drafts, setDrafts] = useState<
    Record<string, { id: string; text: string }>
  >({});
  const [saving, setSaving] = useState<Record<string, boolean>>({});
  const [messages, setMessages] = useState<
    Record<string, { error: boolean; text: string }>
  >({});
  const savingIds = useRef(new Set<string>());
  const inputs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    void readExecutiveOffice()
      .then((result) => {
        if (active) {
          setWorkspaces(result.workspaces);
          setSynced(result.synced_at);
        }
      })
      .catch((reason) => {
        if (active) setLoadError(reason.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reload]);
  const all = executiveRows(workspaces);
  const base = filterExecutiveRows(all, filters);
  const visible = base.filter((row) =>
    quick === "active"
      ? row.project.status === "פעיל"
      : quick === "financial"
        ? row.scope !== null
        : quick === "blocked"
          ? !!row.blockers.length
          : quick === "stale"
            ? row.stale
            : quick === "comments"
              ? !!row.notes.length
              : quick === "overdue"
                ? row.overdue
                : true,
  );
  const stats = executiveStats(visible),
    allStats = executiveStats(all);
  const owners = [
    ...new Map(all.map((row) => [row.owner.id, row.owner])).values(),
  ];
  const values = (rows: string[]) =>
    [...new Set(rows)]
      .sort((a, b) => a.localeCompare(b, "he"))
      .map((id) => ({ id, label: id }));
  const change = <K extends keyof ExecutiveFilters>(
    key: K,
    value: ExecutiveFilters[K],
  ) => setFilters((current) => ({ ...current, [key]: value }));
  const dirty = Object.values(drafts).some((draft) => draft.text.trim());
  useEffect(() => {
    if (!dirty) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  const signature = JSON.stringify({ ...filters, quick });
  const filtering =
    filters.query ||
    filters.owners.length ||
    filters.clients.length ||
    filters.statuses.length ||
    filters.stages.length ||
    filters.condition ||
    filters.blockers ||
    filters.comments ||
    filters.updated ||
    filters.from ||
    filters.to ||
    filters.includeInactive ||
    quick;
  const groups = owners
    .map((owner) => ({
      owner,
      rows: sortExecutiveRows(
        visible.filter((row) => row.owner.id === owner.id),
        sort.key,
        sort.asc,
      ),
    }))
    .filter((group) => group.rows.length);
  const groupKey = (id: string) => signature + "|" + id;
  const moneyGroups = [...stats.financial];
  const scopeTitle =
    moneyGroups
      .map(
        ([basis, value]) =>
          basis +
          ": " +
          costMoney(value.amount) +
          " (" +
          value.count +
          " פרויקטים)",
      )
      .join("\n") || "לא הוזנו נתונים כספיים";
  const kpis = [
    {
      id: "managers",
      label: "מנהלי פרויקטים",
      value: String(stats.managers),
      hint: "מספר מנהלים עם פרויקטים בתוצאות. לחיצה פותחת את כל הקבוצות.",
    },
    {
      id: "active",
      label: "פרויקטים פעילים",
      value: String(stats.active),
      hint: "פרויקטים ייחודיים המסומנים פעיל, לרבות מסירות והתחשבנות סופית. לחיצה מסננת לפעילים.",
    },
    {
      id: "financial",
      label: "היקף כספי",
      value:
        moneyGroups.length === 1
          ? costMoney(moneyGroups[0][1].amount)
          : moneyGroups.length
            ? moneyGroups.length + " בסיסי חישוב"
            : "לא הוזן",
      hint:
        scopeTitle +
        "\nהסכומים נטו להקמה; פרויקט משותף נספר פעם אחת. מקורות שונים מוצגים בנפרד.",
    },
    {
      id: "blocked",
      label: "פרויקטים עם חסמים",
      value: String(stats.blocked),
      hint: "פרויקטים עם חסם מדווח. היעדר דיווח על חסם אינו אישור שהפרויקט תקין.",
    },
    {
      id: "stale",
      label: "טרם עודכנו",
      value: String(stats.stale),
      hint:
        "אין תאריך דיווח או עברו יותר מ־" +
        EXECUTIVE_STALE_DAYS +
        " ימים מעדכון העובד האחרון. התייחסות המנכ״ל אינה מרעננת את הדיווח.",
    },
    {
      id: "comments",
      label: "הערות מנהל",
      value: String(stats.notes),
      hint:
        "מספר ההתייחסויות ב־" +
        stats.commented +
        " פרויקטים ייחודיים. לחיצה מציגה פרויקטים עם הערות.",
    },
  ];
  const openComment = (row: ExecutiveRow) => {
    setExpanded((current) => ({ ...current, [row.key]: true }));
    requestAnimationFrame(() => inputs.current[row.key]?.focus());
  };
  const save = async (row: ExecutiveRow) => {
    const draft = drafts[row.project.id];
    if (!draft?.text.trim() || savingIds.current.has(row.project.id)) return;
    savingIds.current.add(row.project.id);
    setSaving((state) => ({ ...state, [row.project.id]: true }));
    setMessages((state) => ({
      ...state,
      [row.project.id]: { error: false, text: "" },
    }));
    try {
      const result = await addExecutiveComment(
        row.project.id,
        draft.id,
        draft.text,
      );
      setWorkspaces((items) =>
        items.map((workspace) => ({
          ...workspace,
          office_project_status: workspace.office_project_status.some(
            (status) => status.project_id === row.project.id,
          )
            ? workspace.office_project_status.map((status) =>
                status.project_id === row.project.id
                  ? {
                      ...status,
                      manager_comments: result.status.manager_comments,
                      manager_notes: result.status.manager_notes,
                    }
                  : status,
              )
            : workspace.projects.some(
                  (project) => project.id === row.project.id,
                )
              ? [...workspace.office_project_status, result.status]
              : workspace.office_project_status,
        })),
      );
      setDrafts((state) => ({
        ...state,
        [row.project.id]: { id: crypto.randomUUID(), text: "" },
      }));
      setMessages((state) => ({
        ...state,
        [row.project.id]: { error: false, text: "ההתייחסות נשמרה." },
      }));
    } catch (reason) {
      setMessages((state) => ({
        ...state,
        [row.project.id]: {
          error: true,
          text:
            reason instanceof Error
              ? reason.message
              : "השמירה נכשלה. הטקסט נשמר כאן.",
        },
      }));
    } finally {
      savingIds.current.delete(row.project.id);
      setSaving((state) => ({ ...state, [row.project.id]: false }));
    }
  };
  const headers: { key: ExecutiveSort; label: string }[] = [
    { key: "name", label: "פרויקט / מזמין" },
    { key: "status", label: "סטטוס כללי" },
    { key: "due", label: "יעד לגמר השלב" },
    { key: "scope", label: "היקף כספי נטו" },
    { key: "remaining", label: "יתרה לביצוע" },
    { key: "detail", label: "סטטוס מפורט" },
    { key: "blockers", label: "חסמים" },
    { key: "updated", label: "עדכון אחרון" },
    { key: "notes", label: "התייחסות מנהל" },
  ];
  return (
    <div
      className={"executive-office " + (compact ? "is-compact" : "is-expanded")}
      dir="rtl"
    >
      <header className="executive-heading">
        <div>
          <h1>סטטוס פרויקטים משרדי</h1>
          <p>תמונת מצב משרדית | כלל מנהלי הפרויקטים</p>
        </div>
        <div className="executive-heading-actions">
          <small>סנכרון אחרון · {textDate(synced)}</small>
          <FileSkillAction
            uploadOnly
            context="סטטוס פרויקטים משרדי"
            accept=".xlsx,.xls,.csv"
          />
          <button
            disabled={loading || Object.values(saving).some(Boolean)}
            onClick={() => setReload((value) => value + 1)}
          >
            {loading ? "טוען…" : "רענון נתונים"}
          </button>
        </div>
      </header>
      {loadError && (
        <p className="notice error" role="alert">
          {loadError}
        </p>
      )}
      <div className="executive-kpis">
        {kpis.map((kpi) => (
          <button
            key={kpi.id}
            className={quick === kpi.id ? "selected" : ""}
            aria-pressed={quick === kpi.id}
            title={kpi.hint}
            onClick={() =>
              kpi.id === "managers"
                ? setGroupState((current) => ({
                    ...current,
                    ...Object.fromEntries(
                      groups.map((group) => [groupKey(group.owner.id), true]),
                    ),
                  }))
                : setQuick((value) =>
                    value === kpi.id ? "" : (kpi.id as Quick),
                  )
            }
          >
            <small>{kpi.label}</small>
            <strong>{kpi.value}</strong>
            {kpi.id === "financial" && (
              <small>{stats.missingFinancial} פרויקטים ללא היקף כספי</small>
            )}
          </button>
        ))}
      </div>
      {moneyGroups.length > 1 && (
        <div className="executive-money-bases" aria-label="היקף לפי מקור">
          {moneyGroups.map(([basis, value]) => (
            <span key={basis}>
              {basis}: <strong>{costMoney(value.amount)}</strong>
            </span>
          ))}
        </div>
      )}
      <section className="executive-filters" aria-label="סינון פרויקטים">
        <label className="executive-search">
          חיפוש בכל הדיווחים
          <input
            type="search"
            value={filters.query}
            onChange={(event) => change("query", event.target.value)}
            placeholder="פרויקט, מזמין, מנהל, דיווח או הערה"
          />
        </label>
        <MultiFilter
          label="מנהל פרויקט"
          values={owners.map((owner) => ({ id: owner.id, label: owner.name }))}
          selected={filters.owners}
          onChange={(value) => change("owners", value)}
        />
        <MultiFilter
          label="מזמין עבודה"
          values={values(all.map((row) => row.project.client))}
          selected={filters.clients}
          onChange={(value) => change("clients", value)}
        />
        <MultiFilter
          label="סטטוס כללי"
          values={values(all.map((row) => row.status.short_status))}
          selected={filters.statuses}
          onChange={(value) => change("statuses", value)}
        />
        <MultiFilter
          label="שלב הפרויקט"
          values={values(all.map((row) => row.project.current_stage))}
          selected={filters.stages}
          onChange={(value) => change("stages", value)}
        />
        <label>
          מצב בקרה
          <select
            value={filters.condition}
            onChange={(event) => change("condition", event.target.value)}
          >
            <option value="">הכל</option>
            {values(all.map((row) => row.status.condition)).map((value) => (
              <option key={value.id}>{value.label}</option>
            ))}
          </select>
        </label>
        <label>
          חסמים
          <select
            value={filters.blockers}
            onChange={(event) => change("blockers", event.target.value)}
          >
            <option value="">הכל</option>
            <option value="yes">עם חסם מדווח</option>
            <option value="no">ללא חסם מדווח</option>
          </select>
        </label>
        <label>
          הערות מנהל
          <select
            value={filters.comments}
            onChange={(event) => change("comments", event.target.value)}
          >
            <option value="">הכל</option>
            <option value="yes">עם הערות</option>
            <option value="no">ללא הערות</option>
          </select>
        </label>
        <label>
          עדכון
          <select
            value={filters.updated}
            onChange={(event) => change("updated", event.target.value)}
          >
            <option value="">כל המועדים</option>
            <option value="stale">
              לא עודכן / מעל {EXECUTIVE_STALE_DAYS} ימים
            </option>
            <option value="missing">ללא תאריך</option>
            <option value="recent">עודכן לאחרונה</option>
          </select>
        </label>
        <label>
          עודכן מתאריך
          <input
            type="date"
            value={filters.from}
            onChange={(event) => change("from", event.target.value)}
          />
        </label>
        <label>
          עד תאריך
          <input
            type="date"
            value={filters.to}
            onChange={(event) => change("to", event.target.value)}
          />
        </label>
        <label className="executive-checkbox">
          <input
            type="checkbox"
            checked={filters.includeInactive}
            onChange={(event) =>
              change("includeInactive", event.target.checked)
            }
          />
          כולל מוקפאים וסגורים
        </label>
        <button
          onClick={() => {
            setFilters({ ...emptyExecutiveFilters });
            setQuick("");
          }}
        >
          איפוס מסננים
        </button>
      </section>
      <div className="executive-toolbar">
        <span>
          {executiveStats(visible).active} פעילים ·{" "}
          {new Set(visible.map((row) => row.project.id)).size} תוצאות מתוך{" "}
          {new Set(all.map((row) => row.project.id)).size} פרויקטים
        </span>
        <div>
          <button
            onClick={() =>
              setGroupState((current) => ({
                ...current,
                ...Object.fromEntries(
                  groups.map((group) => [groupKey(group.owner.id), true]),
                ),
              }))
            }
          >
            פתח הכל
          </button>
          <button
            onClick={() =>
              setGroupState((current) => ({
                ...current,
                ...Object.fromEntries(
                  groups.map((group) => [groupKey(group.owner.id), false]),
                ),
              }))
            }
          >
            סגור הכל
          </button>
          <button
            aria-pressed={!compact}
            onClick={() => setCompact((value) => !value)}
          >
            {compact ? "תצוגה מורחבת" : "תצוגה קומפקטית"}
          </button>
          <button
            aria-pressed={quick === "overdue"}
            onClick={() =>
              setQuick((value) => (value === "overdue" ? "" : "overdue"))
            }
          >
            יעד שחלף · {executiveStats(base).overdue}
          </button>
        </div>
      </div>
      {dirty && (
        <p className="executive-draft-hint">
          קיימת התייחסות שטרם נשמרה. היא תישמר בטופס גם בעת קיפול וסינון.
        </p>
      )}
      <div className="executive-list" aria-busy={loading}>
        {!loading && !groups.length && !loadError && (
          <p className="panel padded">
            אין פרויקטים התואמים לסינון.{" "}
            <button
              onClick={() => {
                setFilters({ ...emptyExecutiveFilters });
                setQuick("");
              }}
            >
              איפוס
            </button>
          </p>
        )}
        {groups.map((group) => {
          const open = groupState[groupKey(group.owner.id)] ?? !!filtering,
            summary = executiveStats(group.rows);
          const groupMoney = [...summary.financial],
            last = group.rows.map(reportDate).filter(Boolean).sort().at(-1);
          return (
            <section className="executive-manager-group" key={group.owner.id}>
              <button
                className="executive-manager-heading"
                aria-expanded={open}
                aria-controls={"executive-manager-" + group.owner.id}
                onClick={() =>
                  setGroupState((state) => ({
                    ...state,
                    [groupKey(group.owner.id)]: !open,
                  }))
                }
              >
                <span aria-hidden="true">{open ? "⌄" : "‹"}</span>
                <strong>{group.owner.name}</strong>
                <span>
                  {group.rows.length} פרויקטים · {summary.active} פעילים
                </span>
                <span
                  title={groupMoney
                    .map(
                      ([basis, value]) =>
                        basis + ": " + costMoney(value.amount),
                    )
                    .join("\n")}
                >
                  {groupMoney.length === 1
                    ? costMoney(groupMoney[0][1].amount)
                    : groupMoney.length
                      ? groupMoney.length + " בסיסי חישוב"
                      : "היקף לא הוזן"}
                </span>
                <span className={summary.blocked ? "has-blocker" : ""}>
                  {summary.blocked
                    ? "● " + summary.blocked + " עם חסם"
                    : "ללא חסם מדווח"}
                </span>
                <span>{summary.notes} הערות מנהל</span>
                <span className={summary.stale ? "is-stale" : ""}>
                  {summary.stale} טרם עודכנו
                </span>
                <small>עודכן {last ? statusDate(last) : "—"}</small>
              </button>
              {open && (
                <div
                  id={"executive-manager-" + group.owner.id}
                  className="executive-table-wrap"
                >
                  <table className="executive-table">
                    <colgroup>
                      <col className="col-toggle" />
                      <col className="col-project" />
                      <col className="col-status" />
                      <col className="col-date" />
                      <col className="col-money" />
                      <col className="col-money" />
                      <col className="col-detail" />
                      <col className="col-blockers" />
                      <col className="col-date" />
                      <col className="col-comments" />
                    </colgroup>
                    <thead>
                      <tr>
                        <th aria-label="הרחבה" />
                        {headers.map((header) => (
                          <th
                            key={header.key}
                            aria-sort={
                              sort.key === header.key
                                ? sort.asc
                                  ? "ascending"
                                  : "descending"
                                : "none"
                            }
                          >
                            <button
                              onClick={() =>
                                setSort((current) => ({
                                  key: header.key,
                                  asc:
                                    current.key === header.key
                                      ? !current.asc
                                      : true,
                                }))
                              }
                            >
                              {header.label}
                              {sort.key === header.key
                                ? sort.asc
                                  ? " ↑"
                                  : " ↓"
                                : ""}
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {group.rows.map((row) => {
                        const opened = !!expanded[row.key],
                          lastNote = [...row.notes]
                            .reverse()
                            .sort((a, b) =>
                              b.created_at.localeCompare(a.created_at),
                            )
                            .at(0),
                          draft = drafts[row.project.id],
                          notice = messages[row.project.id];
                        return (
                          <Fragment key={row.key}>
                            <tr
                              className={
                                "executive-project-row " +
                                (opened ? "is-open" : "")
                              }
                              onClick={() =>
                                setExpanded((state) => ({
                                  ...state,
                                  [row.key]: !opened,
                                }))
                              }
                            >
                              <td>
                                <button
                                  aria-label={
                                    (opened ? "קיפול " : "הרחבת ") +
                                    row.project.name
                                  }
                                  aria-expanded={opened}
                                  aria-controls={"executive-project-" + row.key}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    setExpanded((state) => ({
                                      ...state,
                                      [row.key]: !opened,
                                    }));
                                  }}
                                >
                                  {opened ? "−" : "+"}
                                </button>
                              </td>
                              <th scope="row">
                                <button
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    setExpanded((state) => ({
                                      ...state,
                                      [row.key]: !opened,
                                    }));
                                  }}
                                >
                                  {row.project.name}
                                </button>
                                <small>
                                  {row.project.client || "מזמין לא צוין"}
                                </small>
                                {row.project.status !== "פעיל" && (
                                  <span className="executive-inactive">
                                    {row.project.status}
                                  </span>
                                )}
                              </th>
                              <td>
                                <span className="executive-status-tag">
                                  {row.status.short_status || "לא הוזן"}
                                </span>
                                <small>{row.project.current_stage}</small>
                              </td>
                              <td className={row.overdue ? "is-stale" : ""}>
                                {statusDate(row.status.stage_due_date)}
                                {row.overdue && <small>היעד חלף</small>}
                              </td>
                              <td>{costMoney(row.scope)}</td>
                              <td>{costMoney(row.remaining)}</td>
                              <td>
                                <div className="executive-clamp">
                                  {row.status.detailed_status ||
                                    "טרם הוזן דיווח"}
                                </div>
                              </td>
                              <td>
                                {row.blockers.length ? (
                                  <div className="executive-clamp has-blocker">
                                    ● {row.blockers.join(" · ")}
                                  </div>
                                ) : (
                                  <span className="muted">—</span>
                                )}
                              </td>
                              <td className={row.stale ? "is-stale" : ""}>
                                {reportDate(row)
                                  ? statusDate(reportDate(row))
                                  : "לא עודכן"}
                              </td>
                              <td>
                                <button
                                  className="executive-comment-shortcut"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    openComment(row);
                                  }}
                                >
                                  {lastNote ? (
                                    <>
                                      <span>💬 {row.notes.length}</span>
                                      <span className="executive-clamp">
                                        {lastNote.text}
                                      </span>
                                    </>
                                  ) : (
                                    "＋ הוסף התייחסות"
                                  )}
                                </button>
                              </td>
                            </tr>
                            {opened && (
                              <tr className="executive-expanded-row">
                                <td colSpan={10}>
                                  <div
                                    className="executive-project-detail"
                                    id={"executive-project-" + row.key}
                                  >
                                    <section>
                                      <h3>מידע כללי וכספי</h3>
                                      <dl>
                                        {[
                                          ["פרויקט", row.project.name],
                                          ["מזמין", row.project.client],
                                          ["מנהל פרויקט", row.owner.name],
                                          [
                                            "סטטוס כללי",
                                            row.status.short_status,
                                          ],
                                          ["שלב", row.project.current_stage],
                                          [
                                            "לו״ז לגמר השלב",
                                            statusDate(
                                              row.status.stage_due_date,
                                            ),
                                          ],
                                          [
                                            "הערות ללו״ז",
                                            row.status.schedule_notes,
                                          ],
                                          [
                                            "היקף כספי נטו",
                                            costMoney(row.scope),
                                          ],
                                          [
                                            "מקור ההיקף",
                                            row.status.budget_source,
                                          ],
                                          ["בסיס הסכום", row.basis],
                                          [
                                            "הערות כספיות",
                                            row.status.budget_notes,
                                          ],
                                          [
                                            "יתרה לביצוע",
                                            costMoney(row.remaining),
                                          ],
                                          [
                                            "הגורם הנדרש לעדכן",
                                            row.status.update_owner,
                                          ],
                                        ].map(([label, value]) => (
                                          <div key={label}>
                                            <dt>{label}</dt>
                                            <dd>{value || "לא הוזן"}</dd>
                                          </div>
                                        ))}
                                      </dl>
                                      {row.status.source.workbook && (
                                        <p className="muted">
                                          מקור: {row.status.source.workbook} ·{" "}
                                          {row.status.source.sheet} · שורה{" "}
                                          {row.status.source.row}
                                        </p>
                                      )}
                                    </section>
                                    <section>
                                      <h3>דיווח מנהל הפרויקט</h3>
                                      <p className="executive-full-text">
                                        {row.status.detailed_status ||
                                          "טרם הוזן דיווח"}
                                      </p>
                                      {statusResponses(row.status).map(
                                        (response, index) => (
                                          <div
                                            className="executive-blocker-detail"
                                            key={index}
                                          >
                                            <strong>חסם {index + 1}</strong>
                                            <p>{response.problem}</p>
                                            <strong>פתרון מוצע</strong>
                                            <p>
                                              {response.solution ||
                                                "טרם שויך פתרון"}
                                            </p>
                                          </div>
                                        ),
                                      )}
                                      {!row.status.blocker_responses &&
                                        statusResponses(row.status).length !==
                                          1 &&
                                        row.status.proposed_solution && (
                                          <p className="executive-full-text">
                                            פתרון קודם:{" "}
                                            {statusSolutions(row.status)}
                                          </p>
                                        )}
                                      {row.status.manager_issue && (
                                        <p className="executive-full-text">
                                          נושא קודם לטיפול מנהל:{" "}
                                          {row.status.manager_issue}
                                        </p>
                                      )}
                                      {row.status.legacy_proposed_solution && (
                                        <p className="executive-full-text">
                                          נוסח קודם:{" "}
                                          {row.status.legacy_proposed_solution}
                                        </p>
                                      )}
                                      <small className="muted">
                                        בדיקה ועדכון הדיווח האחרון:{" "}
                                        {reportDate(row)
                                          ? statusDate(reportDate(row))
                                          : "לא עודכן"}
                                      </small>
                                    </section>
                                    <section className="executive-comments">
                                      <h3>התייחסות מנכ״ל</h3>
                                      <ol>
                                        {[...row.notes]
                                          .sort((a, b) =>
                                            b.created_at.localeCompare(
                                              a.created_at,
                                            ),
                                          )
                                          .map((comment) => (
                                            <li key={comment.id}>
                                              <header>
                                                <strong>
                                                  {comment.author_name ||
                                                    "כותב לא תועד"}
                                                </strong>
                                                <time>
                                                  {comment.created_at
                                                    ? comment.created_at.includes(
                                                        "T",
                                                      )
                                                      ? textDate(
                                                          comment.created_at,
                                                        )
                                                      : statusDate(
                                                          comment.created_at,
                                                        )
                                                    : "מועד לא תועד"}
                                                </time>
                                              </header>
                                              <p>{comment.text}</p>
                                            </li>
                                          ))}
                                      </ol>
                                      {!row.notes.length && (
                                        <p className="muted">
                                          טרם נכתבו התייחסויות.
                                        </p>
                                      )}
                                      <form
                                        onSubmit={(event) => {
                                          event.preventDefault();
                                          void save(row);
                                        }}
                                      >
                                        <label>
                                          התייחסות חדשה
                                          <textarea
                                            ref={(node) => {
                                              inputs.current[row.key] = node;
                                            }}
                                            value={draft?.text ?? ""}
                                            maxLength={6000}
                                            rows={4}
                                            disabled={!!saving[row.project.id]}
                                            onChange={(event) =>
                                              setDrafts((state) => ({
                                                ...state,
                                                [row.project.id]: {
                                                  id: crypto.randomUUID(),
                                                  text: event.target.value,
                                                },
                                              }))
                                            }
                                          />
                                        </label>
                                        <button
                                          className="primary"
                                          disabled={
                                            !draft?.text.trim() ||
                                            !!saving[row.project.id]
                                          }
                                        >
                                          {saving[row.project.id]
                                            ? "שומר…"
                                            : "שמירת התייחסות"}
                                        </button>
                                        {notice?.text && (
                                          <p
                                            role={
                                              notice.error ? "alert" : "status"
                                            }
                                            className={
                                              notice.error
                                                ? "error"
                                                : "executive-saved"
                                            }
                                          >
                                            {notice.text}
                                          </p>
                                        )}
                                      </form>
                                    </section>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          );
        })}
      </div>
      {!loading && allStats.managers === 0 && !loadError && (
        <p className="muted">אין סביבות עבודה עם פרויקטים משויכים.</p>
      )}
    </div>
  );
}
