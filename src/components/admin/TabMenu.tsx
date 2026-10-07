"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

// The "+" at the end of the admin tabs, for the tabs used less often. While
// one of them is open, it shows as a tab of its own beside the button.
export default function TabMenu({ tabs, current }: { tabs: readonly (readonly [string, string])[]; current: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const active = tabs.find(([key]) => key === current);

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
    <div ref={ref} className="relative flex items-center gap-1">
      {active && <span className="shrink-0 rounded-[10px] bg-accent px-3 py-1.5 text-[14px] font-semibold text-white">{active[1]}</span>}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="More sections"
        title="More sections"
        className="flex h-8 w-8 items-center justify-center rounded-[10px] text-text-secondary ring-1 ring-line hover:text-accent hover:ring-accent"
      >
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
          <path d="M7 2v10M2 7h10" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      </button>
      {open && (
        <div role="menu" className="card absolute top-full left-0 z-50 mt-2 w-[220px] p-1.5 shadow-[0_18px_40px_rgba(60,30,10,0.16)]">
          {tabs.map(([key, label]) => (
            <Link
              key={key}
              role="menuitem"
              href={`/admin?tab=${key}`}
              scroll={false}
              onClick={() => setOpen(false)}
              className={`block rounded-xl px-3.5 py-2.5 text-[14.5px] font-semibold hover:bg-paper ${key === current ? "text-accent" : "text-text"}`}
            >
              {label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
