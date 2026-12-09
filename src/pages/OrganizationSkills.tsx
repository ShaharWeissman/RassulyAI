import { useEffect, useRef, useState } from "react";
import { Field, Icon, Modal } from "../components/ui";
import initial from "../data/organizationSkillsSeed.json";
import { cloudEnabled } from "../data/cloudWorkspace";
import {
  importSkillRegistry,
  readOrganizationSkills,
  saveOrganizationSkills,
  type OrganizationSkill,
} from "../data/organizationSkills";
import "../styles/organization-skills.css";

const seed = initial as OrganizationSkill[];
export default function OrganizationSkills({ admin }: { admin: boolean }) {
  const [skills, setSkills] = useState<OrganizationSkill[]>(() => {
    if (!cloudEnabled) {
      try {
        return (
          JSON.parse(
            localStorage.getItem("rassuly-skills-registry") ?? "null",
          ) ?? seed
        );
      } catch {
        return seed;
      }
    }
    return seed;
  });
  const [revision, setRevision] = useState(0);
  const [ready, setReady] = useState(!cloudEnabled);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [author, setAuthor] = useState("");
  const [selected, setSelected] = useState<OrganizationSkill>();
  const [preview, setPreview] = useState<OrganizationSkill[]>();
  const [copied, setCopied] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!cloudEnabled) return;
    let active = true;
    void readOrganizationSkills()
      .then((result) => {
        if (active) {
          setSkills(result.skills);
          setRevision(result.revision);
          setReady(true);
        }
      })
      .catch((reason) => {
        if (active) setError(reason.message);
      });
    return () => {
      active = false;
    };
  }, []);
  const visible = skills.filter(
    (skill) =>
      (!status || skill.status === status) &&
      (!author || skill.author === author) &&
      [skill.name, skill.description, skill.author, skill.command]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <div className="organization-skills">
      <div className="page-heading">
        <div>
          <span className="eyebrow">משרד</span>
          <h1>מרשם סקילים ארגוניים</h1>
          <p className="muted">
            היכולות הארגוניות, דרישות הקלט והתוצרים הצפויים
          </p>
        </div>
        {admin && (
          <>
            <button
              disabled={!ready || busy}
              onClick={() => input.current?.click()}
            >
              <Icon name="file" size={16} /> עדכון מרשם מאקסל
            </button>
            <input
              hidden
              ref={input}
              type="file"
              accept=".xlsx"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                setError("");
                setBusy(true);
                try {
                  if (!/\.xlsx$/i.test(file.name) || file.size > 12000000)
                    throw new Error("בחר קובץ XLSX עד 12 מגה.");
                  setPreview(
                    importSkillRegistry(
                      new Uint8Array(await file.arrayBuffer()),
                    ),
                  );
                } catch (reason) {
                  setError(
                    reason instanceof Error ? reason.message : "הייבוא נכשל.",
                  );
                } finally {
                  setBusy(false);
                  event.target.value = "";
                }
              }}
            />
          </>
        )}
      </div>
      {error && (
        <p className="notice" role="alert">
          {error}
          {!ready && " מוצג בינתיים המרשם המצורף, לקריאה בלבד."}
        </p>
      )}
      <div className="skills-statistics">
        <div>
          <span>סקילים במרשם</span>
          <strong>{skills.length}</strong>
        </div>
        <div>
          <span>מאושרים</span>
          <strong>
            {skills.filter((skill) => skill.status === "מאושר").length}
          </strong>
        </div>
        <div>
          <span>בתהליך אישור</span>
          <strong>
            {skills.filter((skill) => skill.status !== "מאושר").length}
          </strong>
        </div>
      </div>
      <div className="panel padded skills-filters">
        <Field label="חיפוש סקיל">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="שם, תיאור, יוצר או פקודה"
          />
        </Field>
        <Field label="סטטוס">
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">כל הסטטוסים</option>
            <option>מאושר</option>
            <option>בתהליך אישור</option>
          </select>
        </Field>
        <Field label="מאת">
          <select
            value={author}
            onChange={(event) => setAuthor(event.target.value)}
          >
            <option value="">כולם</option>
            {[...new Set(skills.map((skill) => skill.author))].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </Field>
      </div>
      <div className="skills-grid">
        {visible.map((skill) => (
          <article className="skill-card" key={skill.id}>
            <header>
              <span
                className={
                  "skill-status " +
                  (skill.status === "מאושר" ? "approved" : "review")
                }
              >
                {skill.status}
              </span>
              <Icon name="sparkles" size={20} />
            </header>
            <h2>{skill.name}</h2>
            <p>{skill.description}</p>
            <div className="skill-output">
              <span>התוצר</span>
              <strong>{skill.output}</strong>
            </div>
            <footer>
              <span className="muted">מאת {skill.author}</span>
              <button
                onClick={() => {
                  setSelected(skill);
                  setCopied(false);
                }}
              >
                פרטי הסקיל
              </button>
            </footer>
          </article>
        ))}
      </div>
      {!visible.length && (
        <p className="panel padded">לא נמצאו סקילים התואמים לחיפוש.</p>
      )}
      {selected && (
        <Modal title={selected.name} onClose={() => setSelected(undefined)}>
          <span className="skill-status">{selected.status}</span>
          <p>{selected.description}</p>
          <dl className="skill-details">
            <dt>מה נדרש להעלות</dt>
            <dd>{selected.requirements}</dd>
            <dt>תוצר</dt>
            <dd>{selected.output}</dd>
            <dt>מאת</dt>
            <dd>{selected.author}</dd>
            <dt>אופן הפעלה בצ׳אט</dt>
            <dd>
              <bdi>{selected.command}</bdi>
            </dd>
          </dl>
          {selected.command.startsWith("/") && (
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(selected.command);
                  setCopied(true);
                } catch {
                  setError(
                    "לא ניתן להעתיק. ניתן לסמן את הפקודה ולהעתיקה ידנית.",
                  );
                }
              }}
            >
              {copied ? "הפקודה הועתקה" : "העתקת פקודה"}
            </button>
          )}
          <p className="muted">
            המרשם מתאר את הסקילים הארגוניים. הפעלתם מתבצעת בכלי העבודה המתאים.
          </p>
        </Modal>
      )}
      {preview && (
        <Modal
          title="אישור עדכון מרשם הסקילים"
          onClose={() => !busy && setPreview(undefined)}
        >
          <p>{preview.length} סקילים יחליפו את המרשם הקיים.</p>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <ul>
            {preview.map((skill) => (
              <li key={skill.id}>
                {skill.name} · {skill.status}
              </li>
            ))}
          </ul>
          <button
            className="primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                if (cloudEnabled)
                  setRevision(await saveOrganizationSkills(preview, revision));
                else
                  localStorage.setItem(
                    "rassuly-skills-registry",
                    JSON.stringify(preview),
                  );
                setSkills(preview);
                setPreview(undefined);
              } catch (reason) {
                setError(
                  reason instanceof Error ? reason.message : "השמירה נכשלה.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            אישור ושמירה
          </button>
        </Modal>
      )}
    </div>
  );
}
