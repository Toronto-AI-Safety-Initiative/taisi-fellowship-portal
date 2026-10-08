"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { send } from "@/lib/client";
import Sheet from "./Sheet";

// An item is a link (`href`, `external` for another site) or an action.
export type MenuItem = { label: string; href?: string; external?: boolean; onSelect?: () => void };

// The "More" button at the end of the top bar: the less used things, with
// Sign out last. Signing out asks first, since it's easy to tap by mistake.
export default function Menu({ items }: { items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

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

  const row = "flex w-full items-center rounded-xl px-3.5 py-2.5 text-left text-[14.5px] font-semibold hover:bg-paper";

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="btn btn-secondary gap-1.5 px-3 py-1.5 text-[13px]"
      >
        More
        <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden className={open ? "rotate-180" : ""}>
          <path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </button>
      {open && (
        // On phones it rises from the bottom of the screen, so it can't open
        // off the edge whichever side the button lands on.
        <div role="menu" className="card absolute right-0 z-50 mt-2 w-[min(260px,calc(100vw-32px))] p-1.5 shadow-[0_18px_40px_rgba(60,30,10,0.16)] max-sm:fixed max-sm:inset-x-3 max-sm:top-auto max-sm:bottom-3 max-sm:mt-0 max-sm:w-auto max-sm:max-h-[70dvh] max-sm:overflow-y-auto">
          {items.map((item) =>
            item.href ? (
              item.external ? (
                <a key={item.label} role="menuitem" href={item.href} target="_blank" rel="noopener noreferrer" className={`${row} text-text`} onClick={() => setOpen(false)}>
                  {item.label}
                </a>
              ) : (
                <Link key={item.label} role="menuitem" href={item.href} className={`${row} text-text`} onClick={() => setOpen(false)}>
                  {item.label}
                </Link>
              )
            ) : (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                className={`${row} text-text`}
                onClick={() => {
                  setOpen(false);
                  item.onSelect?.();
                }}
              >
                {item.label}
              </button>
            ),
          )}
          {items.length > 0 && <div className="mx-3 my-1 border-t border-line" />}
          <button
            type="button"
            role="menuitem"
            className={`${row} text-muted`}
            onClick={() => {
              setOpen(false);
              setConfirming(true);
            }}
          >
            Sign out
          </button>
        </div>
      )}

      <Sheet small open={confirming} onClose={() => setConfirming(false)} title="Sign out?">
        <div className="flex flex-col gap-2 sm:flex-row-reverse sm:justify-start">
          <button
            type="button"
            className="btn btn-primary py-2.5"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await send("POST", "/api/auth/logout");
              window.location.href = "/login";
            }}
          >
            {busy ? "Signing out…" : "Sign out"}
          </button>
          <button type="button" className="btn btn-secondary py-2.5" onClick={() => setConfirming(false)} autoFocus>
            Stay signed in
          </button>
        </div>
      </Sheet>
    </div>
  );
}
