"use client";

import { send, useAutosave } from "@/lib/client";
import { useState } from "react";

// A big notepad beside the readings, one per week, saved as you type.
export default function NotesPanel({ week, initial }: { week: number; initial: string }) {
  const [notes, setNotes] = useState(initial);
  const { state, error, flush } = useAutosave(notes, (n) => send("PUT", "/api/notes", { week, notes: n }), 800);

  return (
    <div className="card flex h-full flex-col p-4">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2 className="text-[15px] font-semibold">Notes · Week {week}</h2>
        <span className={`text-[12px] ${state === "error" ? "text-danger" : "text-muted"}`}>
          {state === "saving" ? "Saving…" : state === "saved" ? "Saved" : state === "error" ? error || "Not saved" : ""}
        </span>
      </div>
      <textarea
        className="mt-3 w-full flex-1 resize-none rounded-xl bg-paper/60 px-4 py-3 text-[15px] leading-relaxed placeholder:text-muted/70 focus:bg-white focus:outline-none focus:ring-1 focus:ring-accent"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        onBlur={flush}
        placeholder="Thoughts, questions for the discussion, things you disagreed with…"
        aria-label={`Your notes for week ${week}`}
      />
      <p className="mt-2 px-1 text-[12px] text-muted">Saved automatically. Your cohort can't see these.</p>
    </div>
  );
}
