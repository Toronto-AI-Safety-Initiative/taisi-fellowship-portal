"use client";

import { useState } from "react";
import PersonPanel, { type Background } from "@/components/admin/PersonPanel";

// A facilitator's cohort: everyone in it, and what each wrote on their
// application, shown beside the list when their name is clicked. Anyone who
// dropped out or declined (`left`) is greyed out and marked.
export default function CohortPeople({ people }: { people: { id: string; name: string; left?: string; background?: Background }[] }) {
  const [open, setOpen] = useState<string>("");
  const person = people.find((p) => p.id === open);
  if (!people.length) return <p className="text-[15px] text-muted">No one is in your cohort yet.</p>;

  return (
    <div className={person ? "grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]" : ""}>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
        {people.map((p) => {
          const b = p.background;
          const about = b ? [b.year, b.major].filter(Boolean).join(" · ") : "";
          return (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => setOpen((id) => (id === p.id ? "" : p.id))}
                aria-pressed={open === p.id}
                className={`card block w-full px-4 py-3 text-left hover:ring-1 hover:ring-accent ${open === p.id ? "ring-2 ring-accent" : ""} ${p.left ? "opacity-60" : ""}`}
              >
                <span className="flex flex-wrap items-center gap-x-2 text-[15px] font-semibold">
                  <span className="">{p.name}</span>
                  {p.left && <LeftBadge status={p.left} />}
                </span>
                {about && <span className="block truncate text-[13px] text-text-secondary">{about}</span>}
                {b?.track && <span className="block truncate text-[12.5px] text-muted">{b.track}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {person && <PersonPanel placement="inline" key={person.id} name={person.name} background={person.background} onClose={() => setOpen("")} />}
    </div>
  );
}

// "Dropped out · not participating", on the People and Attendance tabs.
export function LeftBadge({ status }: { status: string }) {
  return <span className="rounded-full bg-black/[0.07] px-2 text-[11.5px] leading-[20px] font-semibold text-text-secondary no-underline">{status} · not participating</span>;
}
