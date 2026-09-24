"use client";

import { useEffect } from "react";

// What a fellow wrote on their application about their background, shown
// in a panel down the right of the page. Labels are the application's own
// question wording.
export type Background = { major: string; year: string; track: string; prior: string; ml: string };

// Where it goes: "inline" takes a place in the page's layout (the People
// tab, left of the list); "beside" floats just right of its positioned
// parent without moving anything (the planner's "Not in a cohort" list);
// "fixed" runs down the right of the window. "attached" grows out leftward
// from its positioned parent, as if part of it, over whatever is to the
// left (`width` says how much room there is); with too little room it
// covers the parent instead.
export default function PersonPanel({
  name,
  background,
  onClose,
  placement = "fixed",
  width,
}: {
  name: string;
  background?: Background;
  onClose: () => void;
  placement?: "inline" | "beside" | "fixed" | "attached";
  width?: number;
}) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);

  const about = background ? [background.year, background.major, background.track].filter(Boolean) : [];
  return (
    <aside
      aria-label={name}
      style={placement === "attached" && width ? { width } : undefined}
      className={
        placement === "attached"
          ? width
            ? "slide-left card absolute top-[-1px] right-full bottom-[-1px] z-30 flex flex-col rounded-r-none border-r-0"
            : "slide-left card absolute inset-0 z-30 flex flex-col"
          : placement === "inline"
          ? "slide-left card mb-5 flex flex-col lg:sticky lg:top-20 lg:mb-0 lg:max-h-[calc(100vh-6rem)]"
          : placement === "beside"
            ? "slide-in card fixed inset-x-4 top-20 bottom-4 z-30 flex flex-col shadow-[8px_8px_24px_rgba(27,6,48,0.12)] lg:absolute lg:inset-x-auto lg:top-0 lg:bottom-auto lg:left-full lg:ml-3 lg:max-h-[calc(100vh-6rem)] lg:w-[340px]"
            : "slide-in fixed top-16 right-0 bottom-0 z-40 flex w-full max-w-[380px] flex-col border-l border-line bg-card shadow-[-8px_0_24px_rgba(27,6,48,0.08)]"
      }
    >
      <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
        <div className="min-w-0">
          <p className="text-[17px] font-semibold">{name}</p>
          {about.length > 0 && <p className="mt-0.5 text-[13px] text-text-secondary">{about.join(" · ")}</p>}
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="shrink-0 rounded-full px-2 text-[20px] leading-none text-muted hover:text-accent">
          ×
        </button>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 text-[14px] leading-relaxed">
        {!background ? (
          <p className="text-muted">No application linked.</p>
        ) : (
          <>
            <Answer label="Prior engagement with AI Safety" text={background.prior} />
            <Answer label="ML experience" text={background.ml} />
          </>
        )}
      </div>
    </aside>
  );
}

function Answer({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <p className="text-[12px] font-semibold tracking-[0.06em] text-muted uppercase">{label}</p>
      <p className={`mt-1 whitespace-pre-line ${text ? "" : "text-muted"}`}>{text || "Nothing written."}</p>
    </div>
  );
}
