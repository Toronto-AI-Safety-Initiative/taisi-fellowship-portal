"use client";

import { useState } from "react";
import type { Reading } from "@/lib/data";
import { WEEK_NUMBERS } from "@/lib/schema";

// What fellows logged for one reading.
export type ReadingLogStat = {
  readingId: string;
  rating: number | null;
  minutes: number | null;
  done: boolean;
  problem: boolean;
  feedback: string;
  agree: number | null;
  understanding: number | null;
};

const SECTION_ORDER = ["Core", "Recommended", "Optional", "Extra"];
const SORTS = ["Course order", "Highest rated", "Most read"] as const;
type Sort = (typeof SORTS)[number];

const avg = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
const sectionRank = (s: string) => (SECTION_ORDER.includes(s) ? SECTION_ORDER.indexOf(s) : SECTION_ORDER.length);

// Every reading with how fellows rated it: filter by week and section, sort
// by rating or by how many read it, grouped by week and section or not.
// Clicking a reading shows how its ratings spread, and what fellows wrote.
export default function ReadingsOverview({ readings, logs }: { readings: Reading[]; logs: ReadingLogStat[] }) {
  const [weeks, setWeeks] = useState<number[]>([]);
  const [sections, setSections] = useState<string[]>([]);
  const [sort, setSort] = useState<Sort>("Course order");
  const [byWeek, setByWeek] = useState(true);
  const [bySection, setBySection] = useState(true);
  const [open, setOpen] = useState("");

  const titleOf = new Map(readings.map((r) => [r.id, r.title]));
  const rows = readings.map((r, order) => {
    const mine = logs.filter((l) => l.readingId === r.id);
    return {
      ...r,
      order,
      logs: mine,
      rating: avg(mine.map((l) => l.rating)),
      ratings: mine.filter((l) => l.rating !== null).length,
      read: mine.filter((l) => l.done).length,
      minutes: avg(mine.map((l) => l.minutes)),
    };
  });
  const allSections = [...new Set(readings.map((r) => r.section || "No section"))].sort((a, b) => sectionRank(a) - sectionRank(b));
  const shown = rows
    .filter((r) => (!weeks.length || weeks.includes(r.week)) && (!sections.length || sections.includes(r.section || "No section")))
    .sort((a, b) => {
      if (sort === "Highest rated") return (b.rating ?? -1) - (a.rating ?? -1) || b.ratings - a.ratings || a.order - b.order;
      if (sort === "Most read") return b.read - a.read || a.order - b.order;
      return a.week - b.week || sectionRank(a.section) - sectionRank(b.section) || a.order - b.order;
    });

  // Groups keep the sorted order inside them.
  const groupKey = (r: (typeof rows)[number]) => [byWeek ? `Week ${r.week}` : "", bySection ? r.section || "No section" : ""].filter(Boolean).join(" · ");
  const groups: { key: string; rows: typeof shown }[] = [];
  for (const r of shown) {
    const k = groupKey(r);
    const g = groups.find((x) => x.key === k);
    if (g) g.rows.push(r);
    else groups.push({ key: k, rows: [r] });
  }
  groups.sort((a, b) => {
    const [ra, rb] = [a.rows[0], b.rows[0]];
    return (byWeek ? ra.week - rb.week : 0) || (bySection ? sectionRank(ra.section) - sectionRank(rb.section) : 0);
  });

  const toggle = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);
  const filtered = weeks.length > 0 || sections.length > 0;

  return (
    <div>
      <div className="card space-y-4 px-5 py-4">
        <Row label="Weeks">
          <Toggle on={!weeks.length} onClick={() => setWeeks([])}>
            All weeks
          </Toggle>
          {WEEK_NUMBERS.map((w) => (
            <Toggle key={w} on={weeks.includes(w)} onClick={() => setWeeks(toggle(weeks, w))}>
              Week {w}
            </Toggle>
          ))}
        </Row>
        <Row label="Sections">
          <Toggle on={!sections.length} onClick={() => setSections([])}>
            All sections
          </Toggle>
          {allSections.map((s) => (
            <Toggle key={s} on={sections.includes(s)} onClick={() => setSections(toggle(sections, s))}>
              {s}
            </Toggle>
          ))}
        </Row>
        <Row label="Sort">
          {SORTS.map((s) => (
            <Toggle key={s} on={sort === s} onClick={() => setSort(s)}>
              {s}
            </Toggle>
          ))}
        </Row>
        <Row label="Group">
          <Toggle on={byWeek} onClick={() => setByWeek(!byWeek)}>
            By week
          </Toggle>
          <Toggle on={bySection} onClick={() => setBySection(!bySection)}>
            By section
          </Toggle>
        </Row>
        {filtered && (
          <button
            type="button"
            className="text-[13px] font-semibold text-muted hover:text-accent"
            onClick={() => {
              setWeeks([]);
              setSections([]);
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      <p className="mt-4 text-[13px] text-muted">
        {shown.length} {shown.length === 1 ? "reading" : "readings"} · {logs.filter((l) => l.rating !== null).length} ratings from fellows in all
      </p>
      {groups.map((g) => (
        <section key={g.key || "all"} className="mt-5">
          {g.key && <h3 className="mb-2 px-1 text-[13px] font-semibold tracking-[0.08em] text-muted uppercase">{g.key}</h3>}
          <ul className="card px-4">
            <li aria-hidden className="hidden grid-cols-[minmax(0,1fr)_110px_80px_70px] gap-x-4 border-b border-line py-2 text-[11.5px] font-semibold tracking-[0.08em] text-muted uppercase sm:grid">
              <span>Reading · listed time</span>
              <span>Rating</span>
              <span>Read by</span>
              <span>Logged</span>
            </li>
            {g.rows.map((r) => (
              <li key={r.id} className="border-b border-line last:border-b-0">
                <div
                  role="button"
                  tabIndex={0}
                  aria-expanded={open === r.id}
                  onClick={() => setOpen((o) => (o === r.id ? "" : r.id))}
                  onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setOpen((o) => (o === r.id ? "" : r.id)))}
                  className="grid cursor-pointer gap-x-4 gap-y-1 py-3 sm:grid-cols-[minmax(0,1fr)_110px_80px_70px]"
                >
                  <div className="min-w-0">
                    {r.url ? (
                      <a href={r.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="text-[15px] font-semibold text-accent hover:underline">
                        {r.title || r.url} ↗
                      </a>
                    ) : (
                      <span className="text-[15px] font-semibold">{r.title}</span>
                    )}
                    <p className="text-[12.5px] text-muted">
                      {[!byWeek && `Week ${r.week}`, !bySection && (r.section || "No section"), r.time, r.partOf && `part of ${titleOf.get(r.partOf) ?? "another reading"}`]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <p className="text-[14px] tabular-nums" title={r.ratings ? `${r.ratings} ratings` : "No ratings yet"}>
                    {r.rating !== null ? (
                      <>
                        <span className="font-semibold">{r.rating.toFixed(1)}</span>
                        <span className="text-amber-deep"> ★</span>
                        <span className="text-muted"> ({r.ratings})</span>
                      </>
                    ) : (
                      <span className="text-muted">No ratings</span>
                    )}
                  </p>
                  <p className="text-[14px] text-text-secondary tabular-nums">{r.read} read</p>
                  <p className="text-[14px] text-text-secondary tabular-nums" title="Average time fellows logged">
                    {r.minutes !== null ? `${Math.round(r.minutes)} min` : ""}
                  </p>
                </div>
                {open === r.id && <Details row={r} />}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {shown.length === 0 && <p className="mt-4 text-[14px] text-muted">No readings match.</p>}
    </div>
  );
}

// How one reading's scores spread, and the written feedback on it.
function Details({ row }: { row: { logs: ReadingLogStat[]; time: string; minutes: number | null } }) {
  const feedback = row.logs.map((l) => l.feedback.trim()).filter(Boolean);
  const problems = row.logs.filter((l) => l.problem).length;
  return (
    <div className="mb-4 rounded-xl bg-paper px-4 py-4">
      <div className="grid gap-6 sm:grid-cols-3">
        <Spread label="Rating" values={row.logs.map((l) => l.rating)} />
        <Spread label="Understanding" values={row.logs.map((l) => l.understanding)} />
        <Spread label="Agreement" values={row.logs.map((l) => l.agree)} />
      </div>
      <p className="mt-4 text-[13.5px] text-text-secondary">
        {row.time && `Listed as ${row.time}. `}
        {row.minutes !== null && `Fellows logged ${Math.round(row.minutes)} min on average. `}
        {problems > 0 && `${problems} flagged a problem with it.`}
      </p>
      {feedback.length > 0 && (
        <ul className="mt-3 space-y-2">
          {feedback.map((f, i) => (
            <li key={i} className="rounded-lg bg-card px-3 py-2 text-[14px] leading-relaxed whitespace-pre-wrap">
              {f}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Counts of 1 to 5 as horizontal bars, 5 at the top.
function Spread({ label, values }: { label: string; values: (number | null)[] }) {
  const given = values.filter((v): v is number => v !== null);
  const counts = [5, 4, 3, 2, 1].map((n) => ({ n, count: given.filter((v) => v === n).length }));
  const max = Math.max(1, ...counts.map((c) => c.count));
  return (
    <div>
      <p className="text-[13px] font-semibold">
        {label}
        <span className="ml-1.5 font-normal text-muted">{given.length ? `${avg(given)!.toFixed(1)} avg · ${given.length}` : "none yet"}</span>
      </p>
      {given.length > 0 && (
        <ul className="mt-2 space-y-1">
          {counts.map((c) => (
            <li key={c.n} className="grid grid-cols-[14px_minmax(0,1fr)_24px] items-center gap-2 text-[12.5px]" title={`${c.count} gave ${c.n} (${Math.round((c.count / given.length) * 100)}%)`}>
              <span className="text-right text-muted tabular-nums">{c.n}</span>
              <span className="h-2.5 rounded-r-[4px] bg-accent" style={{ width: c.count ? `${(c.count / max) * 100}%` : 0 }} />
              <span className="text-text-secondary tabular-nums">{c.count}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-semibold">{label}</p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`border px-2.5 py-1 text-[12.5px] font-semibold ${on ? "border-accent bg-accent text-white" : "border-line text-text-secondary hover:border-accent hover:text-accent"}`}
    >
      {children}
    </button>
  );
}
