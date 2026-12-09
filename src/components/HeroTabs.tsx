"use client";

import { Children, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

/**
 * Tabs over the ranking's hero picture: the chart chosen for the data first, then the other views that suit it (bars, map, a top-10
 * table). Every panel is rendered on the server and kept in the HTML; only the selected one is shown. Arrow keys move between tabs.
 */
export default function HeroTabs({ labels, children }: { labels: string[]; children: ReactNode }) {
  const panels = Children.toArray(children);
  const [active, setActive] = useState(0);
  const id = useId();
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (e: KeyboardEvent) => {
    // From the focused tab (it may differ from the selected one after a click elsewhere).
    const at = Math.max(0, tabs.current.findIndex((t) => t === document.activeElement));
    const next = e.key === "ArrowRight" ? at + 1 : e.key === "ArrowLeft" ? at - 1 : e.key === "Home" ? 0 : e.key === "End" ? labels.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const i = (next + labels.length) % labels.length;
    setActive(i);
    tabs.current[i]?.focus();
  };
  return (
    <div className="hero-tabs">
      <div className="hero-tablist" role="tablist" aria-label="Ways to view this ranking" onKeyDown={move}>
        {labels.map((label, i) => (
          <button
            key={label}
            ref={(el) => { tabs.current[i] = el; }}
            type="button"
            role="tab"
            id={`${id}-tab-${i}`}
            aria-selected={i === active}
            aria-controls={`${id}-panel-${i}`}
            tabIndex={i === active ? 0 : -1}
            onClick={() => setActive(i)}
          >
            {label}
          </button>
        ))}
      </div>
      {panels.map((panel, i) => (
        <div key={i} role="tabpanel" id={`${id}-panel-${i}`} aria-labelledby={`${id}-tab-${i}`} hidden={i !== active}>
          {panel}
        </div>
      ))}
    </div>
  );
}
