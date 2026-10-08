"use client";

import { useState } from "react";

// The two curricula as tabs. None is open until one is picked; the pick goes
// in the address (?track=) so the link can be shared.
export default function CurriculumTabs({ tabs, initial }: { tabs: { slug: string; label: string; content: React.ReactNode }[]; initial: string }) {
  const [shown, setShown] = useState(initial);
  const pick = (slug: string) => {
    setShown(slug);
    try {
      history.replaceState(null, "", `?track=${slug}`);
    } catch {}
  };
  const tab = tabs.find((t) => t.slug === shown);

  return (
    <>
      <div role="tablist" aria-label="Curriculum" className="flex gap-1 border-b border-line">
        {tabs.map((t) => (
          <button
            key={t.slug}
            type="button"
            role="tab"
            aria-selected={t.slug === shown}
            onClick={() => pick(t.slug)}
            className={`-mb-px border-b-2 px-4 py-2.5 text-[15px] font-semibold ${
              t.slug === shown ? "border-accent text-accent" : "border-transparent text-text-secondary hover:text-accent"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab ? <div role="tabpanel">{tab.content}</div> : <p className="mt-6 text-[15px] text-muted">Pick a curriculum to see its weeks and readings.</p>}
    </>
  );
}
