import type { KeyboardEvent } from "react";
import "../../styles/project-modules.css";

export default function ModuleTabs<T extends string>({
  items,
  value,
  onChange,
  label,
  prefix,
}: {
  items: readonly { id: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  prefix: string;
}) {
  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = index;
    if (event.key === "ArrowLeft") next = (index + 1) % items.length;
    else if (event.key === "ArrowRight")
      next = (index + items.length - 1) % items.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = items.length - 1;
    else return;
    event.preventDefault();
    onChange(items[next].id);
    event.currentTarget.parentElement
      ?.querySelectorAll<HTMLButtonElement>("button")
      .item(next)
      ?.focus();
  }
  return (
    <div
      className="project-section-tabs"
      role="tablist"
      aria-label={label}
      dir="rtl"
    >
      {items.map((item, index) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          id={`${prefix}-tab-${item.id}`}
          aria-controls={`${prefix}-panel-${item.id}`}
          aria-selected={value === item.id}
          tabIndex={value === item.id ? 0 : -1}
          onClick={() => onChange(item.id)}
          onKeyDown={(event) => move(event, index)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
