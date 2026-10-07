"use client";

import { useState } from "react";
import type { Reading } from "@/lib/data";
import { CURRICULA, WEEK_NUMBERS } from "@/lib/schema";

// What fellows logged for one reading.
export type ReadingLogStat = {
  personId: string;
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

// The same reading listed more than once (say, once for each track) is one
// row, matched on its link.
const sameLink = (url: string) => url.trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/[/#?]+$/, "");
// Which tracks a reading is for. No tracks set means every track.
function trackLabel(tracks: string[][]) {
  if (tracks.some((t) => !t.length)) return "Both tracks";
  const all = new Set(tracks.flat());
  const names = CURRICULA.filter((c) => all.has(c.track)).map((c) => (c.slug === "technical" ? "Technical" : "Governance"));
  return names.length === CURRICULA.length ? "Both tracks" : names.join(", ");
}

// Every reading with how fellows rated it: filter by week and section, sort
// by rating or by how many read it, grouped by week and section or not.
// Clicking a reading shows how its ratings spread, and what fellows wrote.
export default function ReadingsOverview({ readings, logs, people }: { readings: Reading[]; logs: ReadingLogStat[]; people: Record<string, string> }) {
  const [weeks, setWeeks] = useState<number[]>([]);
  const [sections, setSections] = useState<string[]>([]);
  const [sort, setSort] = useState<Sort>("Course order");
  const [byWeek, setByWeek] = useState(true);
  const [bySection, setBySection] = useState(true);
  const [open, setOpen] = useState("");

  const titleOf = new Map(readings.map((r) => [r.id, r.title]));
  const merged = new Map<string, Reading[]>();
  for (const r of readings) {
    const key = r.url ? sameLink(r.url) : r.id;
    merged.set(key, [...(merged.get(key) ?? []), r]);
  }
  const rows = [...merged.values()].map((copies) => {
    const r = [...copies].sort((a, b) => a.week - b.week || sectionRank(a.section) - sectionRank(b.section))[0];
    const ids = new Set(copies.map((c) => c.id));
    const mine = logs.filter((l) => ids.has(l.readingId));
    return {
      ...r,
      order: readings.indexOf(copies[0]),
      weeks: [...new Set(copies.map((c) => c.week))].sort((a, b) => a - b),
      sections: [...new Set(copies.map((c) => c.section || "No section"))],
      listed: copies.length,
      track: trackLabel(copies.map((c) => c.tracks ?? [])),
      logs: mine,
      rating: avg(mine.map((l) => l.rating)),
      ratings: mine.filter((l) => l.rating !== null).length,
      read: mine.filter((l) => l.done).length,
      minutes: avg(mine.map((l) => l.minutes)),
    };
  });
  const allSections = [...new Set(readings.map((r) => r.section || "No section"))].sort((a, b) => sectionRank(a) - sectionRank(b));
  const shown = rows
    .filter((r) => (!weeks.length || r.weeks.some((w) => weeks.includes(w))) && (!sections.length || r.sections.some((x) => sections.includes(x))))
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
                      {[
                        r.track,
                        !byWeek ? `Week ${r.weeks.join(", ")}` : r.weeks.length > 1 && `also week ${r.weeks.slice(1).join(", ")}`,
                        !bySection ? r.sections.join(", ") : r.sections.length > 1 && `also ${r.sections.filter((x) => x !== (r.section || "No section")).join(", ")}`,
                        r.listed > 1 && `listed ${r.listed} times, ratings combined`,
                        r.time,
                        r.partOf && `part of ${titleOf.get(r.partOf) ?? "another reading"}`,
                      ]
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
                {open === r.id && <Details row={r} people={people} />}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {shown.length === 0 && <p className="mt-4 text-[14px] text-muted">No readings match.</p>}
    </div>
  );
}

// How one reading's scores spread (only the scores someone gave), and the
// written feedback on it. Clicking a score lists who gave it.
const SCALES = [
  ["rating", "Rating"],
  ["understanding", "Understanding"],
  ["agree", "Agreement"],
] as const;
function Details({ row, people }: { row: { logs: ReadingLogStat[]; time: string; minutes: number | null }; people: Record<string, string> }) {
  const [picked, setPicked] = useState<{ scale: (typeof SCALES)[number][0]; n: number } | null>(null);
  const feedback = row.logs.filter((l) => l.feedback.trim());
  const problems = row.logs.filter((l) => l.problem).length;
  const scales = SCALES.filter(([k]) => row.logs.some((l) => l[k] !== null));
  const who = picked ? row.logs.filter((l) => l[picked.scale] === picked.n) : [];
  const name = (id: string) => people[id] || "Someone no longer on the roster";
  return (
    <div className="mb-4 rounded-xl bg-paper px-4 py-4">
      {scales.length === 0 && <p className="text-[13.5px] text-muted">No ratings yet.</p>}
      <div className="flex flex-wrap items-start gap-x-10 gap-y-5">
        {scales.map(([k, label]) => (
          <Spread
            key={k}
            label={label}
            values={row.logs.map((l) => l[k])}
            picked={picked?.scale === k ? picked.n : null}
            onPick={(n) => setPicked((p) => (p?.scale === k && p.n === n ? null : { scale: k, n }))}
          />
        ))}
        {picked && (
          <div className="min-w-[200px] flex-1">
            <p className="text-[13px] font-semibold">
              {SCALES.find(([k]) => k === picked.scale)![1]} {picked.n}
              <span className="ml-1.5 font-normal text-muted">
                {who.length} {who.length === 1 ? "person" : "people"}
              </span>
            </p>
            <ul className="mt-1.5 space-y-0.5 text-[14px]">
              {who.map((l, i) => (
                <li key={i}>{name(l.personId)}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <p className="mt-4 text-[13.5px] text-text-secondary">
        {row.time && `Listed as ${row.time}. `}
        {row.minutes !== null && `Fellows logged ${Math.round(row.minutes)} min on average. `}
        {problems > 0 && `${problems} flagged a problem with it.`}
      </p>
      {feedback.length > 0 && (
        <ul className="mt-3 space-y-2">
          {feedback.map((l, i) => (
            <li key={i} className="rounded-lg bg-card px-3 py-2 text-[14px] leading-relaxed whitespace-pre-wrap">
              {l.feedback.trim()}
              <span className="mt-1 block text-[12.5px] text-muted">{name(l.personId)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Counts of 1 to 5 as horizontal bars, 5 at the top. Each row is a button.
function Spread({ label, values, picked, onPick }: { label: string; values: (number | null)[]; picked: number | null; onPick: (n: number) => void }) {
  const given = values.filter((v): v is number => v !== null);
  const counts = [5, 4, 3, 2, 1].map((n) => ({ n, count: given.filter((v) => v === n).length }));
  const max = Math.max(1, ...counts.map((c) => c.count));
  return (
    <div className="w-[260px] max-w-full">
      <p className="text-[13px] font-semibold">
        {label}
        <span className="ml-1.5 font-normal text-muted">{given.length ? `${avg(given)!.toFixed(1)} avg · ${given.length}` : "none yet"}</span>
      </p>
      {given.length > 0 && (
        <ul className="mt-2 space-y-1">
          {counts.map((c) => (
            <li key={c.n}>
              <button
                type="button"
                disabled={!c.count}
                aria-pressed={picked === c.n}
                onClick={() => onPick(c.n)}
                title={`${c.count} gave ${c.n} (${Math.round((c.count / given.length) * 100)}%)${c.count ? ". Click to see who." : ""}`}
                className={`grid w-full grid-cols-[14px_minmax(0,1fr)_24px] items-center gap-2 rounded px-1 py-0.5 text-[12.5px] enabled:hover:bg-card ${picked === c.n ? "bg-card ring-1 ring-accent" : ""}`}
              >
                <span className="text-right text-muted tabular-nums">{c.n}</span>
                <span className="h-2.5 rounded-r-[4px] bg-accent" style={{ width: c.count ? `${(c.count / max) * 100}%` : 0 }} />
                <span className="text-left text-text-secondary tabular-nums">{c.count}</span>
              </button>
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
