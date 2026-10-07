"use client";

import { useEffect, useState } from "react";

// Three columns: weeks, the page, notes. Either side column folds down to a
// slim rail for more room, and the choice is remembered on this device.
// On a phone it's one column; minmax(0, 1fr) keeps that column to the
// screen's width rather than its widest content.
const NO_NOTES = {
  open: "lg:grid-cols-[180px_minmax(0,1fr)]",
  closed: "lg:grid-cols-[40px_minmax(0,1fr)]",
};
const COLUMNS = {
  "open-open": "lg:grid-cols-[180px_minmax(0,1fr)_minmax(300px,380px)]",
  "closed-open": "lg:grid-cols-[40px_minmax(0,1fr)_minmax(300px,380px)]",
  "open-closed": "lg:grid-cols-[180px_minmax(0,1fr)_40px]",
  "closed-closed": "lg:grid-cols-[40px_minmax(0,1fr)_40px]",
};

function useRemembered(key: string) {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    try {
      if (localStorage.getItem(key) === "closed") setOpen(false);
    } catch {}
  }, [key]);
  const set = (value: boolean) => {
    setOpen(value);
    try {
      localStorage.setItem(key, value ? "open" : "closed");
    } catch {}
  };
  return [open, set] as const;
}

export default function PortalLayout({ weeks, notes, children }: { weeks: React.ReactNode; notes?: React.ReactNode; children: React.ReactNode }) {
  const [weeksOpen, setWeeksOpen] = useRemembered("portal:weeks");
  const [notesOpen, setNotesOpen] = useRemembered("portal:notes");

  return (
    <div
      className={`mx-auto grid max-w-[1600px] grid-cols-[minmax(0,1fr)] gap-6 px-4 pt-5 pb-24 sm:px-6 lg:gap-7 ${
        notes ? COLUMNS[`${weeksOpen ? "open" : "closed"}-${notesOpen ? "open" : "closed"}`] : NO_NOTES[weeksOpen ? "open" : "closed"]
      }`}
    >
      <aside className="min-w-0 lg:sticky lg:top-24 lg:self-start">
        {weeksOpen ? (
          <div>
            <Fold label="Hide weeks" onClick={() => setWeeksOpen(false)} direction="left" className="mb-2 hidden lg:flex" />
            {weeks}
          </div>
        ) : (
          <Rail label="Weeks" onClick={() => setWeeksOpen(true)} direction="right" />
        )}
      </aside>

      <main className="min-w-0">{children}</main>

      {notes && (
        <aside className="min-w-0 lg:sticky lg:top-24 lg:h-[calc(100dvh-11rem)]">
          {notesOpen ? (
            <div className="flex h-[420px] flex-col lg:h-full">
              <Fold label="Hide notes" onClick={() => setNotesOpen(false)} direction="right" className="mb-2 hidden self-end lg:flex" />
              <div className="min-h-0 flex-1">{notes}</div>
            </div>
          ) : (
            <Rail label="Notes" onClick={() => setNotesOpen(true)} direction="left" />
          )}
        </aside>
      )}
    </div>
  );
}

const Chevron = ({ direction }: { direction: "left" | "right" }) => (
  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden className={direction === "left" ? "" : "rotate-180"}>
    <path d="M7.5 2.5L4 6l3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
  </svg>
);

function Fold({ label, onClick, direction, className }: { label: string; onClick: () => void; direction: "left" | "right"; className: string }) {
  return (
    <button type="button" onClick={onClick} className={`items-center gap-1.5 px-2 py-1 text-[12px] font-semibold text-muted hover:text-accent ${className}`}>
      {direction === "left" && <Chevron direction="left" />}
      {label}
      {direction === "right" && <Chevron direction="right" />}
    </button>
  );
}

// The folded column: a slim strip you click to open it again.
function Rail({ label, onClick, direction }: { label: string; onClick: () => void; direction: "left" | "right" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Show ${label.toLowerCase()}`}
      className="card flex w-full items-center justify-center gap-2 py-3 text-[12.5px] font-semibold text-muted hover:text-accent lg:h-[220px] lg:flex-col lg:py-4"
    >
      <Chevron direction={direction} />
      <span className="lg:[writing-mode:vertical-rl]">{label}</span>
    </button>
  );
}
