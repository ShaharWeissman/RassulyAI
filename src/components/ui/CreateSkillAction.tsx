import { useState } from "react";
import { Field, Icon, Modal } from "./index";

export default function CreateSkillAction({
  context,
  projectName,
  scope,
}: {
  context: string;
  projectName: string;
  scope: string;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [instructions, setInstructions] = useState("");
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setName(`סקיל ${context}`);
          setInstructions("");
          setOpen(true);
        }}
      >
        <Icon name="sparkles" size={16} /> יצירת סקיל
      </button>
      {open && (
        <Modal title={`יצירת סקיל · ${context}`} onClose={() => setOpen(false)}>
          <form
            className="form-grid"
            onSubmit={(event) => {
              event.preventDefault();
              const safeScope =
                scope
                  .toLowerCase()
                  .replace(/[^a-z0-9-]+/g, "-")
                  .replace(/^-|-$/g, "") || "project-skill";
              const body = `---\nname: ${safeScope}\ndescription: ${JSON.stringify(name.trim())}\n---\n\n# ${name.trim()}\n\nפרויקט: ${projectName}\nתחום: ${context}\n\n## הנחיות\n\n${instructions.trim()}\n`;
              const url = URL.createObjectURL(
                new Blob([body], { type: "text/markdown;charset=utf-8" }),
              );
              const link = document.createElement("a");
              link.href = url;
              link.download = "SKILL.md";
              document.body.append(link);
              link.click();
              link.remove();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
              setOpen(false);
            }}
          >
            <Field label="שם הסקיל" className="full">
              <input
                required
                maxLength={120}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            <Field label="הנחיות לסקיל" className="full">
              <textarea
                required
                rows={6}
                maxLength={6000}
                placeholder="מה הסקיל צריך לבדוק, לחלץ או להכין מתוך הקבצים?"
                value={instructions}
                onChange={(event) => setInstructions(event.target.value)}
              />
            </Field>
            <p className="muted full">
              תיווצר תבנית SKILL.md להורדה עם ההנחיות וההקשר של הלשונית. יצירת
              התבנית אינה מפעילה עיבוד AI.
            </p>
            <div className="form-actions full">
              <button
                className="primary"
                disabled={!name.trim() || !instructions.trim()}
              >
                יצירת סקיל והורדה
              </button>
              <button type="button" onClick={() => setOpen(false)}>
                ביטול
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
