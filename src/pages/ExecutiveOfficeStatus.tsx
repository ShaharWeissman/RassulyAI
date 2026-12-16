import ExecutiveProjectWorkspace from "../components/ExecutiveWorkspace";
import { useExecutivePreference } from "../hooks/useExecutivePreference";
import { useEffect, useRef, useState } from "react";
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
import FileSkillAction from "../components/ui/FileSkillAction";
import "../styles/executive-office.css";
import "../styles/executive-workspace.css";
const textDate = (value: string) =>
  value
    ? new Intl.DateTimeFormat("he-IL", {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: "Asia/Jerusalem",
      }).format(new Date(value))
    : "טרם סונכרן";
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
  const [filters, setFilters] = useExecutivePreference<ExecutiveFilters>(
    "filters",
    {
      ...emptyExecutiveFilters,
    },
  );
  const [quick, setQuick] = useExecutivePreference<Quick>("quick", "");
  const [groupState, setGroupState] = useExecutivePreference<
    Record<string, boolean>
  >("groups", {});
  const [compact, setCompact] = useExecutivePreference("compact", true);
  const [sort, setSort] = useExecutivePreference<{
    key: ExecutiveSort;
    asc: boolean;
  }>("sort", {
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
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.code === "KeyK") {
        event.preventDefault();
        search.current?.focus();
        search.current?.select();
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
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
            ref={search}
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
      {!loading && !groups.length && !loadError && (
        <p className="panel padded">אין פרויקטים התואמים לסינון.</p>
      )}
      <ExecutiveProjectWorkspace
        groups={groups}
        isOpen={(id) => groupState[groupKey(id)] ?? !!filtering}
        toggleGroup={(id) =>
          setGroupState((state) => ({
            ...state,
            [groupKey(id)]: !(state[groupKey(id)] ?? !!filtering),
          }))
        }
        compact={compact}
        sort={sort}
        onSort={(key) =>
          setSort((current) => ({
            key,
            asc: current.key === key ? !current.asc : true,
          }))
        }
        drafts={drafts}
        onDraft={(id, text) =>
          setDrafts((state) => ({
            ...state,
            [id]: { id: crypto.randomUUID(), text },
          }))
        }
        saving={saving}
        messages={messages}
        onSave={save}
        loading={loading}
      />
      {!loading && allStats.managers === 0 && !loadError && (
        <p className="muted">אין סביבות עבודה עם פרויקטים משויכים.</p>
      )}
    </div>
  );
}
