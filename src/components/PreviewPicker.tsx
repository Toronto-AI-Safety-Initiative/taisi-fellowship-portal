"use client";

import { useEffect, useRef, useState } from "react";

// In a facilitator preview, the button naming who you're seeing the portal
// as; it opens a list of every facilitator to switch to. The last one picked
// is where "Preview as a facilitator" opens next time.
export default function PreviewPicker({ current, facilitators }: { current: string; facilitators: { id: string; name: string; cohorts: string }[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const name = facilitators.find((f) => f.id === current)?.name ?? "a facilitator";

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" className="btn btn-secondary gap-1.5 px-3 py-1.5 text-[13px]">
        Previewing {name}
        <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden className={open ? "rotate-180" : ""}>
          <path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </button>
      {open && (
        <div
          role="menu"
          className="card absolute right-0 z-50 mt-2 max-h-[60vh] w-[min(300px,calc(100vw-32px))] overflow-y-auto p-1.5 shadow-[0_18px_40px_rgba(60,30,10,0.16)] max-sm:fixed max-sm:inset-x-3 max-sm:top-auto max-sm:bottom-3 max-sm:mt-0 max-sm:w-auto"
        >
          {facilitators.map((f) => (
            <a
              key={f.id}
              role="menuitem"
              href={`/preview/facilitator?as=${f.id}`}
              aria-current={f.id === current ? "true" : undefined}
              className={`block rounded-xl px-3.5 py-2 hover:bg-paper ${f.id === current ? "text-accent" : "text-text"}`}
            >
              <span className="block text-[14.5px] font-semibold">{f.name}</span>
              {f.cohorts && <span className="block text-[12.5px] text-muted">{f.cohorts}</span>}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
