"use client";

import { useEffect, useMemo, useState } from "react";
import Chips from "@/components/Chips";
import Sheet from "@/components/Sheet";
import { describe, fits, slotLabel, startTimes, type Availability } from "@/lib/availability";
import { send, useAutosave } from "@/lib/client";
import { suggestMatching } from "@/lib/matching";
import { SESSION_LENGTHS, cohortName, nextNumber, trackShort, type Plan, type PlanGroup } from "@/lib/plan";

export type PlannerFellow = { id: string; name: string; major: string; year: string; track: string; timetable: string; availability: Availability };
// `preferences` and `comments` are their own words from Airtable.
export type PlannerFacilitator = { id: string; name: string; preferences: string; comments: string; availability: Availability };

type Fit = "fit" | "miss" | "none" | null;
type Start = { day: number; start: number };
const POOL = "pool";
const SIZES = [6, 8, 10, 12, 14, 16];

const lengthLabel = (m: number) => (m % 60 ? `${Math.floor(m / 60)}.5 hr` : `${m / 60} hr`);
const hasAvailability = (a: Availability) => a.some((d) => d.length > 0);

// Sorting fellows into cohorts. Pick a facilitator to light up who can make
// their times, drag fellows (or click several, then "Move here") into a
// cohort, and pick the cohort's meeting time from its facilitator's free
// times, or let "Suggest a matching" fill it in. The draft saves as you go;
// nothing reaches Airtable until Finalize.
export default function Planner({
  fellows,
  facilitators,
  storedNumbers,
  initial,
  airtable,
}: {
  fellows: PlannerFellow[];
  facilitators: PlannerFacilitator[];
  // Each existing cohort's Group name in Airtable, to tell whether its
  // number still needs writing.
  storedNumbers: Record<string, string>;
  initial: Plan;
  airtable: Plan;
}) {
  const [plan, setPlan] = useState(initial);
  const [focus, setFocus] = useState("");
  const [onlyFits, setOnlyFits] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [over, setOver] = useState("");
  const [confirming, setConfirming] = useState<"" | "submit" | "reset">("");
  const [removing, setRemoving] = useState<PlanGroup | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [suggested, setSuggested] = useState<{ before: Plan; placed: number } | null>(null);
  const saving = useAutosave(plan, (p) => send("PUT", "/api/admin/plan", { plan: p }), 600);
  // Warn before leaving with a change that hasn't reached the server.
  useEffect(() => {
    if (saving.state !== "saving" && saving.state !== "error") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saving.state]);

  const byId = useMemo(() => new Map(fellows.map((f) => [f.id, f])), [fellows]);
  const facilitator = (id: string) => facilitators.find((f) => f.id === id);
  const firstName = (id: string) => facilitator(id)?.name.split(" ")[0] ?? "";
  // Tracks as fellows chose them, most common first.
  const tracks = useMemo(() => {
    const count = new Map<string, number>();
    fellows.forEach((f) => f.track && count.set(f.track, (count.get(f.track) ?? 0) + 1));
    return [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)!);
  }, [fellows]);
  const [maxSize, setMaxSize] = useState(() => {
    const perGroup = Math.ceil(fellows.length / Math.max(1, initial.groups.length));
    return SIZES.find((s) => s >= perGroup) ?? SIZES.at(-1)!;
  });

  // Every meeting start that works for all of a cohort's facilitators.
  const startsFor = (ids: string[]): Start[] => {
    const [first, ...rest] = ids.map(facilitator).filter((f): f is PlannerFacilitator => !!f);
    if (!first) return [];
    return startTimes(first.availability, plan.length).filter((s) => rest.every((f) => fits(f.availability, s.day, s.start, plan.length)));
  };
  // Who can make at least one of each facilitator's times.
  const fitsFacilitator = useMemo(() => {
    const out = new Map<string, Set<string>>();
    for (const fac of facilitators) {
      const starts = startTimes(fac.availability, plan.length);
      out.set(fac.id, new Set(fellows.filter((f) => starts.some((s) => fits(f.availability, s.day, s.start, plan.length))).map((f) => f.id)));
    }
    return out;
  }, [facilitators, fellows, plan.length]);

  const fitIn = (g: PlanGroup, f: PlannerFellow): Fit => {
    if (!hasAvailability(f.availability)) return "none";
    if (g.day !== null && g.start !== null) return fits(f.availability, g.day, g.start, plan.length) ? "fit" : "miss";
    if (g.facilitatorIds.length) return startsFor(g.facilitatorIds).some((s) => fits(f.availability, s.day, s.start, plan.length)) ? "fit" : "miss";
    return null;
  };
  const fitPool = (f: PlannerFellow): Fit => {
    if (!focus) return null;
    if (!hasAvailability(f.availability)) return "none";
    return fitsFacilitator.get(focus)?.has(f.id) ? "fit" : "miss";
  };

  function move(ids: string[], to: string) {
    setPlan((p) => {
      const strip = (list: string[]) => list.filter((id) => !ids.includes(id));
      return {
        ...p,
        pool: to === POOL ? [...strip(p.pool), ...ids] : strip(p.pool),
        groups: p.groups.map((g) => ({ ...g, fellowIds: g.key === to ? [...strip(g.fellowIds), ...ids] : strip(g.fellowIds) })),
      };
    });
    setSelected([]);
    setSuggested(null);
  }
  const setGroup = (key: string, change: Partial<PlanGroup>) =>
    setPlan((p) => ({ ...p, groups: p.groups.map((g) => (g.key === key ? { ...g, ...change } : g)) }));

  function addCohort() {
    const key = `new-${Date.now().toString(36)}`;
    setPlan((p) => ({
      ...p,
      groups: [...p.groups, { key, cohortId: "", number: nextNumber(p.groups), track: tracks[0] ?? "", facilitatorIds: [], day: null, start: null, fellowIds: [] }],
    }));
  }
  function removeCohort(g: PlanGroup) {
    setPlan((p) => ({
      ...p,
      pool: [...p.pool, ...g.fellowIds],
      groups: p.groups.filter((x) => x.key !== g.key),
      removed: g.cohortId ? [...p.removed, g.cohortId] : p.removed,
    }));
    setRemoving(null);
  }
  function suggest() {
    const result = suggestMatching(plan, fellows, facilitators, maxSize);
    setSuggested({ before: plan, placed: result.placed });
    setPlan(result.plan);
  }

  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const drop = (to: string) => (e: React.DragEvent) => {
    e.preventDefault();
    setOver("");
    const id = e.dataTransfer.getData("text/plain");
    if (byId.has(id)) move(selected.includes(id) ? selected : [id], to);
  };
  const dropTarget = (to: string) => ({
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      setOver(to);
    },
    onDragLeave: () => setOver((o) => (o === to ? "" : o)),
    onDrop: drop(to),
  });

  // What Finalize would change, against Airtable as it is now.
  const changes = useMemo(() => {
    const was = new Map<string, string>();
    airtable.groups.forEach((g) => g.fellowIds.forEach((id) => was.set(id, g.cohortId)));
    let moved = 0;
    for (const g of plan.groups) for (const id of g.fellowIds) if (!g.cohortId || was.get(id) !== g.cohortId) moved++;
    moved += plan.pool.filter((id) => was.has(id)).length;
    const created = plan.groups.filter((g) => !g.cohortId && (g.fellowIds.length || g.facilitatorIds.length)).length;
    const updated = plan.groups.filter((g) => {
      const a = airtable.groups.find((x) => x.cohortId === g.cohortId);
      if (!a) return false;
      const retimed = g.start !== null && (a.day !== g.day || a.start !== g.start || plan.length !== airtable.length);
      return retimed || a.track !== g.track || a.facilitatorIds.join() !== g.facilitatorIds.join() || storedNumbers[g.cohortId] !== String(g.number);
    }).length;
    return { moved, created, updated };
  }, [plan, airtable, storedNumbers]);

  async function submit() {
    setBusy(true);
    setError("");
    await saving.flush();
    const result = await send("POST", "/api/admin/plan", { plan });
    if (!result.ok) {
      setBusy(false);
      return setError(result.error);
    }
    window.location.reload();
  }
  async function reset() {
    setBusy(true);
    const result = await send("PUT", "/api/admin/plan", { plan: null });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setPlan(airtable);
    setSuggested(null);
    setConfirming("");
  }

  const q = query.trim().toLowerCase();
  const matches = (f: PlannerFellow) => !q || [f.name, f.major, f.track, f.year].some((s) => s.toLowerCase().includes(q));
  const pool = plan.pool
    .map((id) => byId.get(id)!)
    .filter((f) => f && matches(f) && (!onlyFits || !focus || fitPool(f) === "fit"))
    .sort((a, b) => Number(fitPool(b) === "fit") - Number(fitPool(a) === "fit") || a.name.localeCompare(b.name));
  const changed = changes.moved + changes.created + changes.updated + plan.removed.length > 0;

  return (
    <div onKeyDown={(e) => e.key === "Escape" && setSelected([])}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[22px] font-semibold">Make cohorts</h2>
          <p className="mt-1 text-[15px] text-text-secondary">Your draft saves as you go. Airtable, fellows and facilitators see nothing until you finalize.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className={`text-[13px] ${saving.state === "error" ? "text-danger" : "text-muted"}`} aria-live="polite">
            {saving.state === "saving" ? "Saving…" : saving.state === "saved" ? "Draft saved" : saving.state === "error" ? `Not saved: ${saving.error}` : ""}
          </span>
          <button type="button" className="btn btn-secondary" onClick={() => setConfirming("reset")}>
            Start over
          </button>
          <button type="button" className="btn btn-primary" disabled={!changed} onClick={() => setConfirming("submit")}>
            Finalize cohorts
          </button>
        </div>
      </div>
      {error && (
        <p className="mt-3 text-sm text-danger" role="alert">
          {error}
        </p>
      )}

      <div className="mt-5 flex flex-wrap gap-x-8 gap-y-4">
        <Chips label="Sessions last" size="sm" options={SESSION_LENGTHS} value={plan.length} onChange={(length) => setPlan((p) => ({ ...p, length }))} format={lengthLabel} />
        <Chips
          label="Light up who fits"
          size="sm"
          options={["", ...facilitators.map((f) => f.id)]}
          value={focus}
          onChange={setFocus}
          format={(id) => (id ? `${facilitator(id)!.name} · ${fitsFacilitator.get(id)?.size ?? 0}` : "Nobody")}
        />
      </div>

      <div className="card mt-5 flex flex-wrap items-end gap-x-6 gap-y-3 p-4">
        <Chips label="Up to this many per cohort" size="sm" options={SIZES} value={maxSize} onChange={setMaxSize} />
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-secondary" onClick={suggest} disabled={!plan.pool.length}>
            Suggest a matching
          </button>
          {suggested && (
            <>
              <span className="text-[13.5px] text-text-secondary">
                Placed {suggested.placed} of {suggested.before.pool.length}.{plan.pool.length ? ` ${plan.pool.length} didn't fit any cohort's time and track.` : ""}
              </span>
              <button
                type="button"
                className="text-[13px] font-semibold text-accent"
                onClick={() => {
                  setPlan(suggested.before);
                  setSuggested(null);
                }}
              >
                Undo
              </button>
            </>
          )}
        </div>
        <p className="w-full text-[12.5px] text-muted">
          Picks a time for each cohort that has a facilitator but no time, then places everyone not in a cohort, hardest to place first, into the emptiest cohort of their track they can make. Nobody already in a cohort is moved.
        </p>
      </div>

      <div className="mt-6 grid items-start gap-5 lg:grid-cols-[320px_1fr]">
        <section
          {...dropTarget(POOL)}
          aria-label="Not in a cohort"
          className={`card flex flex-col p-3 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] ${over === POOL ? "ring-2 ring-accent" : ""}`}
        >
          <div className="flex items-baseline justify-between gap-2 px-1">
            <h3 className="text-[16px] font-semibold">Not in a cohort</h3>
            <span className="text-[13px] text-muted tabular-nums">{plan.pool.length}</span>
          </div>
          <input type="search" className="field mt-2 px-3 py-1.5 text-[13.5px]" placeholder="Name, major, track or year" aria-label="Filter fellows" value={query} onChange={(e) => setQuery(e.target.value)} />
          {focus && (
            <label className="mt-2 flex items-center gap-2 px-1 text-[13px] text-text-secondary">
              <input type="checkbox" checked={onlyFits} onChange={(e) => setOnlyFits(e.target.checked)} />
              Only who fits {firstName(focus)}
            </label>
          )}
          {selected.length > 0 && plan.pool.some((id) => !selected.includes(id)) && (
            <button type="button" className="mt-2 text-left text-[13px] font-semibold text-accent" onClick={() => move(selected, POOL)}>
              Move {selected.length} selected here
            </button>
          )}
          <ul className="mt-2 min-h-16 flex-1 space-y-1.5 overflow-y-auto">
            {pool.map((f) => (
              <li key={f.id}>
                <FellowTile fellow={f} fit={fitPool(f)} selected={selected.includes(f.id)} onToggle={() => toggle(f.id)} />
              </li>
            ))}
            {pool.length === 0 && <li className="px-1 py-2 text-[13px] text-muted">{plan.pool.length ? "No one matches." : "Everyone is in a cohort."}</li>}
          </ul>
        </section>

        <div>
          <div className="grid gap-4 xl:grid-cols-2">
            {plan.groups.map((g) => (
              <GroupTile
                key={g.key}
                group={g}
                name={cohortName(g.number, g.track, g.facilitatorIds.map((id) => facilitator(id)?.name ?? ""))}
                fellows={g.fellowIds.map((id) => byId.get(id)!).filter(Boolean)}
                facilitators={facilitators}
                tracks={tracks}
                starts={startsFor(g.facilitatorIds)}
                length={plan.length}
                fitIn={(f) => fitIn(g, f)}
                selected={selected}
                over={over === g.key}
                dropTarget={dropTarget(g.key)}
                onToggle={toggle}
                onMoveHere={() => move(selected, g.key)}
                onChange={(change) => setGroup(g.key, change)}
                onRemove={() => setRemoving(g)}
              />
            ))}
            <button
              type="button"
              onClick={addCohort}
              className="flex min-h-40 items-center justify-center rounded-[14px] border-2 border-dashed border-line text-[15px] font-semibold text-muted hover:border-accent hover:text-accent"
            >
              + Add a cohort
            </button>
          </div>
        </div>
      </div>

      <Sheet open={confirming === "submit"} onClose={() => setConfirming("")} title="Finalize cohorts?">
        <ul className="list-disc space-y-1 pl-5 text-[15px]">
          {changes.created > 0 && <li>{changes.created === 1 ? "1 new cohort" : `${changes.created} new cohorts`} created</li>}
          {changes.updated > 0 && <li>{changes.updated === 1 ? "1 cohort" : `${changes.updated} cohorts`} updated (name, track, facilitators or time)</li>}
          {plan.removed.length > 0 && <li>{plan.removed.length === 1 ? "1 cohort" : `${plan.removed.length} cohorts`} deleted from Airtable</li>}
          {changes.moved > 0 && <li>{changes.moved === 1 ? "1 fellow" : `${changes.moved} fellows`} moved to a new cohort</li>}
        </ul>
        <p className="mt-3 text-[14px] text-text-secondary">
          This writes to Airtable. Fellows see their new cohort, meeting time and doc on their next visit, and appear on its facilitator&apos;s attendance list.
          Attendance already taken stays on their record.
        </p>
        <div className="mt-5 flex gap-3">
          <button type="button" className="btn btn-primary" disabled={busy} onClick={submit}>
            {busy ? "Saving to Airtable…" : "Yes, finalize"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setConfirming("")}>
            Cancel
          </button>
        </div>
      </Sheet>

      <Sheet open={!!removing} onClose={() => setRemoving(null)} title="Delete this cohort?">
        <p className="text-[15px]">
          {removing?.fellowIds.length ? `Its ${removing.fellowIds.length === 1 ? "fellow goes" : `${removing.fellowIds.length} fellows go`} back to "Not in a cohort". ` : ""}
          {removing?.cohortId
            ? "It's already in Airtable, so finalizing will delete it there too, along with its meeting time and doc link."
            : "It isn't in Airtable yet, so nothing else changes."}
        </p>
        <div className="mt-5 flex gap-3">
          <button type="button" className="btn btn-primary" onClick={() => removing && removeCohort(removing)}>
            Yes, delete it
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setRemoving(null)}>
            Keep it
          </button>
        </div>
      </Sheet>

      <Sheet open={confirming === "reset"} onClose={() => setConfirming("")} title="Start over?">
        <p className="text-[15px]">This throws away your draft and goes back to the cohorts as they are in Airtable.</p>
        <div className="mt-5 flex gap-3">
          <button type="button" className="btn btn-primary" disabled={busy} onClick={reset}>
            Yes, start over
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setConfirming("")}>
            Keep my draft
          </button>
        </div>
      </Sheet>
    </div>
  );
}

const FIT_STYLE: Record<Exclude<Fit, null>, string> = {
  fit: "border-live/50 bg-live/10",
  miss: "border-danger/45 bg-danger/10",
  none: "border-dashed border-line bg-card",
};

// Year of study as a small coloured tag: "Y1" to "Y4", "Grad", or the
// answer itself for anything else.
const YEAR_STYLES = ["bg-amber-mist text-plum-deep", "bg-amber text-plum-deep", "bg-plum-light text-white", "bg-plum text-white"];
function yearTag(year: string) {
  if (!year) return null;
  const n = /^(\d)(st|nd|rd|th) year/i.exec(year)?.[1];
  if (n) return { label: `Y${n}`, style: YEAR_STYLES[Math.min(Number(n), 4) - 1] };
  if (/grad/i.test(year)) return { label: "Grad", style: "bg-live text-white" };
  if (/not a u of t/i.test(year)) return { label: "Not UofT", style: "bg-black/[0.08] text-text" };
  return { label: year, style: "bg-black/[0.08] text-text" };
}

function FellowTile({
  fellow,
  fit,
  otherTrack = false,
  selected,
  onToggle,
}: {
  fellow: PlannerFellow;
  fit: Fit;
  otherTrack?: boolean;
  selected: boolean;
  onToggle: () => void;
}) {
  const year = yearTag(fellow.year);
  return (
    <button
      type="button"
      draggable
      onDragStart={(e) => e.dataTransfer.setData("text/plain", fellow.id)}
      onClick={onToggle}
      aria-pressed={selected}
      title={fellow.timetable || "No availability given"}
      className={`block w-full cursor-grab rounded-[10px] border px-2.5 py-1.5 text-left active:cursor-grabbing ${fit ? FIT_STYLE[fit] : "border-line bg-card"} ${
        selected ? "ring-2 ring-accent" : ""
      }`}
    >
      <span className="flex items-center gap-1.5">
        <span className="min-w-0 truncate text-[13.5px] font-semibold">{fellow.name}</span>
        {year && (
          <span title={fellow.year} className={`shrink-0 rounded-full px-1.5 text-[11px] leading-[18px] font-semibold ${year.style}`}>
            {year.label}
          </span>
        )}
      </span>
      {fellow.major && <span className="block truncate text-[12px] text-text-secondary">{fellow.major}</span>}
      {fellow.track && (
        <span className={`block truncate text-[12px] ${otherTrack ? "font-semibold text-danger" : "text-muted"}`} title={otherTrack ? "A different track from this cohort's" : undefined}>
          {fellow.track}
        </span>
      )}
      {fit === "none" && <span className="block text-[12px] text-muted">No availability given</span>}
    </button>
  );
}

function GroupTile({
  group,
  name,
  fellows,
  facilitators,
  tracks,
  starts,
  length,
  fitIn,
  selected,
  over,
  dropTarget,
  onToggle,
  onMoveHere,
  onChange,
  onRemove,
}: {
  group: PlanGroup;
  name: string;
  fellows: PlannerFellow[];
  facilitators: PlannerFacilitator[];
  tracks: string[];
  starts: Start[];
  length: number;
  fitIn: (f: PlannerFellow) => Fit;
  selected: string[];
  over: boolean;
  dropTarget: React.HTMLAttributes<HTMLElement>;
  onToggle: (id: string) => void;
  onMoveHere: () => void;
  onChange: (change: Partial<PlanGroup>) => void;
  onRemove: () => void;
}) {
  const green = fellows.filter((f) => fitIn(f) === "fit").length;
  const red = fellows.filter((f) => fitIn(f) === "miss").length;
  const value = group.day !== null && group.start !== null ? `${group.day}:${group.start}` : "";
  const offList = value && !starts.some((s) => `${s.day}:${s.start}` === value);
  const whoFits = (s: Start) => fellows.filter((f) => fits(f.availability, s.day, s.start, length));
  // The two times the most of this cohort can make.
  const best = fellows.length
    ? starts
        .map((s) => ({ ...s, count: whoFits(s).length }))
        .filter((s) => s.count > 0)
        .sort((a, b) => b.count - a.count)
        .slice(0, 2)
    : [];

  return (
    <section {...dropTarget} aria-label={name} className={`card flex flex-col p-4 ${over ? "ring-2 ring-accent" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h3 className="text-[16px] font-semibold">{name}</h3>
        {tracks.length > 1 && (
          <div className="flex overflow-hidden rounded-full border border-line" role="radiogroup" aria-label={`Track for ${name}`}>
            {tracks.map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={group.track === t}
                title={t}
                onClick={() => onChange({ track: t })}
                className={`px-2.5 py-0.5 text-[12.5px] font-semibold ${group.track === t ? "bg-accent text-white" : "text-muted hover:text-accent"}`}
              >
                {trackShort(t)}
              </button>
            ))}
          </div>
        )}
      </div>
      <p className="mt-1 flex items-center gap-3 text-[13px] tabular-nums">
        <span className="text-muted">{fellows.length === 1 ? "1 fellow" : `${fellows.length} fellows`}</span>
        {green > 0 && (
          <span className="flex items-center gap-1 text-live">
            <span className="h-2 w-2 rounded-full bg-live" aria-hidden /> {green} fit
          </span>
        )}
        {red > 0 && (
          <span className="flex items-center gap-1 text-danger">
            <span className="h-2 w-2 rounded-full bg-danger" aria-hidden /> {red} don&apos;t
          </span>
        )}
      </p>

      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={`Facilitators for ${name}`}>
        {facilitators.map((p) => {
          const on = group.facilitatorIds.includes(p.id);
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={on}
              onClick={() => onChange({ facilitatorIds: on ? group.facilitatorIds.filter((id) => id !== p.id) : [...group.facilitatorIds, p.id] })}
              title={p.preferences || undefined}
              className={`border px-2 py-0.5 text-[12.5px] font-semibold ${on ? "border-accent bg-accent text-white" : "border-line text-muted hover:border-accent hover:text-accent"}`}
            >
              {p.name}
            </button>
          );
        })}
      </div>

      {group.facilitatorIds.map((id) => {
        const p = facilitators.find((f) => f.id === id);
        if (!p) return null;
        const free = describe(p.availability);
        return (
          <div key={id} className="mt-3 rounded-[10px] bg-paper px-3 py-2 text-[12.5px] leading-relaxed text-text-secondary">
            {p.preferences && (
              <p>
                <span className="font-semibold text-text">{p.name.split(" ")[0]}:</span> <span className="font-semibold text-accent">{p.preferences}</span>
              </p>
            )}
            <details>
              <summary className="cursor-pointer font-semibold text-text">When {p.name.split(" ")[0]} is free</summary>
              <div className="mt-1">{free.length ? free.map((line) => <p key={line}>{line}</p>) : <p>No times given yet.</p>}</div>
              {p.comments && <p className="mt-2 whitespace-pre-line">{p.comments}</p>}
            </details>
          </div>
        );
      })}

      <label className="mt-3 block">
        <span className="sr-only">Meeting time for {name}</span>
        <select
          className="field py-1.5 text-[14px]"
          value={value}
          disabled={!group.facilitatorIds.length && !value}
          onChange={(e) => {
            const [day, start] = e.target.value ? e.target.value.split(":").map(Number) : [null, null];
            onChange({ day, start });
          }}
        >
          <option value="">{group.facilitatorIds.length ? (starts.length ? "Pick a meeting time" : "No times work for every facilitator") : "Pick a facilitator first"}</option>
          {offList && (
            <option value={value}>
              {slotLabel(group.day!, group.start!, length)} · {whoFits({ day: group.day!, start: group.start! }).length} of {fellows.length} fit (outside the facilitator&apos;s times)
            </option>
          )}
          {starts.map((s) => (
            <option key={`${s.day}:${s.start}`} value={`${s.day}:${s.start}`}>
              {slotLabel(s.day, s.start, length)} · {whoFits(s).length} of {fellows.length} fit
            </option>
          ))}
        </select>
      </label>

      {best.length > 0 && (
        <div className="mt-2 space-y-1">
          <p className="text-[12px] font-semibold tracking-[0.06em] text-muted uppercase">Best times for this cohort</p>
          {best.map((s) => {
            const missing = fellows.filter((f) => !fits(f.availability, s.day, s.start, length));
            const on = group.day === s.day && group.start === s.start;
            return (
              <button
                key={`${s.day}:${s.start}`}
                type="button"
                onClick={() => onChange({ day: s.day, start: s.start })}
                aria-pressed={on}
                className={`block w-full rounded-[10px] border px-2.5 py-1.5 text-left text-[13px] ${on ? "border-accent bg-accent/5" : "border-line hover:border-accent"}`}
              >
                <span className="font-semibold">{slotLabel(s.day, s.start, length)}</span>
                <span className="text-text-secondary">
                  {" "}
                  · {s.count} of {fellows.length} can make it
                </span>
                {missing.length > 0 && <span className="block text-[12px] text-danger">Can&apos;t: {missing.map((f) => f.name).join(", ")}</span>}
              </button>
            );
          })}
        </div>
      )}

      {selected.length > 0 && !selected.every((id) => group.fellowIds.includes(id)) && (
        <button type="button" className="mt-3 text-left text-[13px] font-semibold text-accent" onClick={onMoveHere}>
          Move {selected.length} selected here
        </button>
      )}
      <ul className="mt-3 grid min-h-16 flex-1 content-start gap-1.5 sm:grid-cols-2">
        {fellows.map((f) => (
          <li key={f.id}>
            <FellowTile fellow={f} fit={fitIn(f)} otherTrack={!!group.track && !!f.track && f.track !== group.track} selected={selected.includes(f.id)} onToggle={() => onToggle(f.id)} />
          </li>
        ))}
        {fellows.length === 0 && <li className="text-[13px] text-muted sm:col-span-2">Drag fellows here.</li>}
      </ul>
      <button type="button" className="mt-3 self-start text-[12.5px] font-semibold text-muted hover:text-danger" onClick={onRemove}>
        Delete this cohort
      </button>
    </section>
  );
}
