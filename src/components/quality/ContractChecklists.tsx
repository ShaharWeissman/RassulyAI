const examples = [
  "בינוי וגמרים",
  "חשמל",
  "אינסטלציה",
  "מיזוג אוויר",
  "תקשורת",
  "גילוי אש ועשן",
];

export default function ContractChecklists({
  chapters,
}: {
  chapters: string[];
}) {
  const names = chapters.length ? [...new Set(chapters)] : examples;
  return (
    <section>
      <div className="section-heading">
        <div>
          <h2>רשימות תיוג לפי פרקי החוזה</h2>
          <p className="muted">
            תוכן לדוגמה להמחשת ההנחיות בכל פרק. ניתן להחליף בהמשך ברשימות התיוג
            של הפרויקט.
          </p>
        </div>
      </div>
      <div className="project-checklist-grid">
        {names.map((chapter, index) => (
          <article className="project-checklist-card" key={chapter}>
            <header>
              <h3>{chapter}</h3>
              <span className="subtle-label">
                {String(index + 1).padStart(2, "0")} · לדוגמה
              </span>
            </header>
            <ul>
              {["דוגמה 1", "דוגמה 2"].map((text) => (
                <li key={text}>
                  <span
                    className="project-checklist-square"
                    aria-hidden="true"
                  />
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
}
