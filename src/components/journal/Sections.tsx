import { useState, type ReactNode } from "react";

type Panel = { label: string; content: ReactNode };

// Keep paired forms mounted on mobile so switching sections preserves drafts.
export function Sections({
  label,
  panels,
  paired = false,
}: {
  label: string;
  panels: Panel[];
  paired?: boolean;
}) {
  const [choice, select] = useState("");
  const current = panels.find((p) => p.label === choice) ?? panels[0];
  return (
    <div className={paired ? "fj-pair" : "fj-panels"}>
      <div className="fj-picks" role="group" aria-label={label}>
        {panels.map((panel) => (
          <button
            type="button"
            key={panel.label}
            aria-pressed={current === panel}
            onClick={() => select(panel.label)}
          >
            {panel.label}
          </button>
        ))}
      </div>
      {paired ? (
        panels.map((p) => (
          <div className="fj-pane" key={p.label} data-active={p === current}>
            {p.content}
          </div>
        ))
      ) : (
        <div className="fj-pane space-y-5" key={current.label}>
          {current.content}
        </div>
      )}
    </div>
  );
}
