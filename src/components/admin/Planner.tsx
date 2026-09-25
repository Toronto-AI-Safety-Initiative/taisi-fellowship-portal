"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Chips from "@/components/Chips";
import Sheet from "@/components/Sheet";
import PersonPanel, { type Background } from "@/components/admin/PersonPanel";
import { DAY_NAMES, DAYS, fits, slotLabel, startTimes, subtract, timeLabel, type Availability } from "@/lib/availability";
import { send, useAutosave } from "@/lib/client";
import { otherWeekendDay, suggestMatching } from "@/lib/matching";
import { BREAK, SESSION_LENGTHS, cohortName, earliestFor, firstMeetingFor, shortDate, toHHMM, toMinutes, nextNumber, prefersTrack, trackShort, type Plan, type PlanGroup } from "@/lib/plan";

export type PlannerFellow = Background & { id: string; name: string; timetable: string; availability: Availability };
// `preferences` and `comments` are their own words from Airtable.
export type PlannerFacilitator = { id: string; name: string; preferences: string; comments: string; availability: Availability };

type Fit = "fit" | "miss" | "none" | null;
type Start = { day: number; start: number };
const POOL = "pool";
const COHORT_DRAG = "application/x-taisi-cohort";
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
  facilitators: allFacilitators,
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
  // Every change to the draft goes through setPlan, which keeps a history
  // for Undo and Redo (and Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z).
  const [plan, setPlanNow] = useState(initial);
  const planRef = useRef(initial);
  const [past, setPast] = useState<Plan[]>([]);
  const [future, setFuture] = useState<Plan[]>([]);
  const setPlan = (next: Plan | ((p: Plan) => Plan)) => {
    const prev = planRef.current;
    const value = typeof next === "function" ? next(prev) : next;
    if (value === prev) return;
    planRef.current = value;
    setPast((list) => [...list.slice(-99), prev]);
    setFuture([]);
    setPlanNow(value);
  };
  const undo = () => {
    const prev = past.at(-1);
    if (!prev) return;
    setPast((list) => list.slice(0, -1));
    setFuture((list) => [planRef.current, ...list]);
    planRef.current = prev;
    setPlanNow(prev);
    setNote("");
  };
  const redo = () => {
    const next = future[0];
    if (!next) return;
    setFuture((list) => list.slice(1));
    setPast((list) => [...list, planRef.current]);
    planRef.current = next;
    setPlanNow(next);
    setNote("");
  };
  const undoRef = useRef({ undo, redo });
  undoRef.current = { undo, redo };
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || (e.target as Element).closest?.("input, textarea")) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) undoRef.current.undo();
      else if ((k === "z" && e.shiftKey) || k === "y") undoRef.current.redo();
      else return;
      e.preventDefault();
    };
    document.addEventListener("keydown", keys);
    return () => document.removeEventListener("keydown", keys);
  }, []);
  const [query, setQuery] = useState("");
  const [trackFilter, setTrackFilter] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [over, setOver] = useState("");
  const [confirming, setConfirming] = useState<"" | "submit" | "reset" | "suggest" | "clear">("");
  const [removing, setRemoving] = useState<PlanGroup | null>(null);
  // A time being hovered in a cohort's list of times: lights up that
  // cohort's fellows and everyone not in a cohort for that time.
  const [hover, setHover] = useState<(Start & { key: string }) | null>(null);
  const [hoverGroup, setHoverGroup] = useState("");
  // A cohort clicked to keep its greens and reds lit while you scroll the
  // sidebar. Clicking anywhere outside the cohorts and sidebar, or Escape,
  // lets go.
  const [pinned, setPinned] = useState("");
  const lit = pinned || hoverGroup;
  useEffect(() => {
    if (!pinned) return;
    const away = (e: MouseEvent) => {
      if (!(e.target as Element).closest?.("[data-cohort], [data-pool]")) setPinned("");
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setPinned("");
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [pinned]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // What the last "Suggest a matching" or "Clear unpinned" did.
  const [note, setNote] = useState("");
  const saving = useAutosave(plan, (p) => send("PUT", "/api/admin/plan", { plan: p }), 600);
  // Warn before leaving with a change that hasn't reached the server.
  useEffect(() => {
    if (saving.state !== "saving" && saving.state !== "error") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saving.state]);

  const byId = useMemo(() => new Map(fellows.map((f) => [f.id, f])), [fellows]);
  // Facilitators with the times blocked off in this draft taken out, so the
  // lists of times and "Suggest a matching" skip them.
  const facilitators = useMemo(
    () => allFacilitators.map((f) => ({ ...f, availability: subtract(f.availability, plan.blocked[f.id] ?? []) })),
    [allFacilitators, plan.blocked],
  );
  const setBlocked = (ids: string[], change: (list: [number, number, number][]) => [number, number, number][]) =>
    setPlan((p) => ({ ...p, blocked: { ...p.blocked, ...Object.fromEntries(ids.map((id) => [id, change(p.blocked[id] ?? [])])) } }));
  const facilitator = (id: string) => facilitators.find((f) => f.id === id);
  // Tracks as fellows chose them, most common first.
  const tracks = useMemo(() => {
    const count = new Map<string, number>();
    fellows.forEach((f) => f.track && count.set(f.track, (count.get(f.track) ?? 0) + 1));
    return [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)!);
  }, [fellows]);
  // "Suggest a matching" keeps 1st and 2nd years together, and 3rd and 4th.
  const [groupYears, setGroupYears] = useState(false);
  // A facilitator's weekend cohorts all meet on Saturday or all on Sunday.
  const [oneWeekend, setOneWeekend] = useState(false);
  const [maxSize, setMaxSize] = useState(() => {
    const perGroup = Math.ceil(fellows.length / Math.max(1, initial.groups.length));
    return SIZES.find((s) => s >= perGroup) ?? SIZES.at(-1)!;
  });

  // The sessions a facilitator has in other cohorts than this one, with the
  // break they need either side.
  const elsewhere = (id: string, key: string) =>
    plan.groups
      .filter((x) => x.key !== key && x.facilitatorIds.includes(id) && x.day !== null && x.start !== null)
      .flatMap((x) => [
        [x.day!, Math.max(0, x.start! - BREAK), x.start! + plan.length + BREAK] as [number, number, number],
        ...(oneWeekend ? otherWeekendDay(x.day!) : []),
      ]);
  // Every meeting start that works for all of a cohort's facilitators,
  // leaving out times their other cohorts already meet.
  const startsFor = (g: PlanGroup): Start[] => {
    const free = g.facilitatorIds
      .map(facilitator)
      .filter((f): f is PlannerFacilitator => !!f)
      .map((f) => subtract(f.availability, elsewhere(f.id, g.key)));
    const [first, ...rest] = free;
    if (!first) return [];
    const floor = earliestFor(plan, g);
    return startTimes(first, plan.length).filter((s) => s.start >= floor && rest.every((a) => fits(a, s.day, s.start, plan.length)));
  };
  // Another cohort of the same facilitator meeting at an overlapping time, or
  // less than BREAK minutes before or after.
  const clashFor = (g: PlanGroup) => {
    if (g.day === null || g.start === null) return "";
    const other = plan.groups.find(
      (x) =>
        x.key !== g.key &&
        x.day === g.day &&
        x.start !== null &&
        x.start < g.start! + plan.length + BREAK &&
        g.start! < x.start + plan.length + BREAK &&
        x.facilitatorIds.some((id) => g.facilitatorIds.includes(id)),
    );
    if (!other) return "";
    const who = other.facilitatorIds.filter((id) => g.facilitatorIds.includes(id)).map((id) => facilitator(id)?.name.split(" ")[0]);
    const overlaps = other.start! < g.start! + plan.length && g.start! < other.start! + plan.length;
    return `${overlaps ? "Overlaps" : `Less than ${BREAK} min from`} ${who.join(" and ")}'s ${cohortName(other.number, other.track, other.facilitatorIds.map((id) => facilitator(id)?.name ?? ""))}`;
  };
  const timeFit = (f: PlannerFellow, s: Start): Fit =>
    !hasAvailability(f.availability) ? "none" : fits(f.availability, s.day, s.start, plan.length) ? "fit" : "miss";
  const fitIn = (g: PlanGroup, f: PlannerFellow): Fit => {
    if (hover?.key === g.key) return timeFit(f, hover);
    if (!hasAvailability(f.availability)) return "none";
    if (g.day !== null && g.start !== null) return fits(f.availability, g.day, g.start, plan.length) ? "fit" : "miss";
    if (g.facilitatorIds.length) return startsFor(g).some((s) => fits(f.availability, s.day, s.start, plan.length)) ? "fit" : "miss";
    return null;
  };
  // Everyone not in a cohort lights up for the time or cohort under the
  // pointer.
  const fitPool = (f: PlannerFellow): Fit => {
    if (hover) return timeFit(f, hover);
    const g = plan.groups.find((x) => x.key === lit);
    return g ? fitIn(g, f) : null;
  };

  function move(ids: string[], to: string) {
    setPlan((p) => {
      const strip = (list: string[]) => list.filter((id) => !ids.includes(id));
      return {
        ...p,
        pool: to === POOL ? [...strip(p.pool), ...ids] : strip(p.pool),
        groups: p.groups.map((g) => ({
          ...g,
          fellowIds: g.key === to ? [...strip(g.fellowIds), ...ids] : strip(g.fellowIds),
          pinnedIds: g.key === to ? g.pinnedIds : strip(g.pinnedIds),
        })),
      };
    });
    setSelected([]);
  }
  const setGroup = (key: string, change: Partial<PlanGroup>) =>
    setPlan((p) => ({ ...p, groups: p.groups.map((g) => (g.key === key ? { ...g, ...change } : g)) }));

  function addCohort() {
    const key = `new-${Date.now().toString(36)}`;
    setPlan((p) => ({
      ...p,
      groups: [...p.groups, { key, cohortId: "", number: nextNumber(p.groups), track: tracks[0] ?? "", facilitatorIds: [], day: null, start: null, fellowIds: [], pinnedIds: [], locked: false, earliest: null, firstMeeting: null }],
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
  const togglePin = (key: string, id: string) =>
    setPlan((p) => ({
      ...p,
      groups: p.groups.map((g) => (g.key === key ? { ...g, pinnedIds: g.pinnedIds.includes(id) ? g.pinnedIds.filter((x) => x !== id) : [...g.pinnedIds, id] } : g)),
    }));
  // Everyone in an unlocked cohort who isn't pinned goes back to "Not in a
  // cohort".
  const unpinnedCount = plan.groups.reduce((n, g) => n + (g.locked ? 0 : g.fellowIds.filter((id) => !g.pinnedIds.includes(id)).length), 0);
  function clearUnpinned() {
    setNote(`Cleared ${unpinnedCount === 1 ? "1 fellow" : `${unpinnedCount} fellows`}.`);
    setPlan((p) => ({
      ...p,
      pool: [...p.pool, ...p.groups.flatMap((g) => (g.locked ? [] : g.fellowIds.filter((id) => !g.pinnedIds.includes(id))))],
      groups: p.groups.map((g) => (g.locked ? g : { ...g, fellowIds: g.fellowIds.filter((id) => g.pinnedIds.includes(id)) })),
    }));
  }
  function suggest() {
    const result = suggestMatching(plan, fellows, facilitators, maxSize, { groupYears, oneWeekend });
    const left = result.plan.pool.length;
    setNote(`Placed ${result.placed} of ${result.total}.${left ? ` ${left} didn't fit any cohort's time and track.` : ""}`);
    setPlan(result.plan);
  }

  // Clicking a fellow selects them (for "Move here") and shows their
  // background on the right.
  const [viewing, setViewing] = useState("");
  // On wide screens the controls stay put and the two columns ("Not in a
  // cohort" and the cohorts) fill the rest of the window, each scrolling on
  // its own.
  // Start over and Finalize sit beside the admin tabs, in a slot the page
  // leaves for them.
  const [tabActions, setTabActions] = useState<Element | null>(null);
  useEffect(() => setTabActions(document.getElementById("tab-actions")), []);
  const columnsRef = useRef<HTMLDivElement>(null);
  const [columnsHeight, setColumnsHeight] = useState(640);
  useEffect(() => {
    const measure = () => {
      const top = (columnsRef.current?.getBoundingClientRect().top ?? 0) + window.scrollY;
      setColumnsHeight(Math.max(420, window.innerHeight - top));
    };
    measure();
    window.addEventListener("resize", measure);
    // Scrolling with the pointer anywhere outside the two columns (the
    // margins, the controls) scrolls the cohorts.
    const wheel = (e: WheelEvent) => {
      const cohorts = cohortsRef.current;
      const target = e.target as Element;
      if (!cohorts || window.innerWidth < 1024 || target.closest?.("[data-pool], [data-cohorts], dialog, aside")) return;
      cohorts.scrollBy({ top: e.deltaY });
    };
    window.addEventListener("wheel", wheel, { passive: true });
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("wheel", wheel);
    };
    // Measured again once Start over and Finalize have moved up beside the tabs.
  }, [tabActions]);
  const cohortsRef = useRef<HTMLDivElement>(null);
  // The panel grows leftward out of the "Not in a cohort" list, into the
  // margin beside it, so nothing on the page moves. `room` is how wide that
  // margin is.
  const poolRef = useRef<HTMLElement>(null);
  const [room, setRoom] = useState(0);
  useEffect(() => {
    if (!viewing) return;
    const measure = () => setRoom(Math.floor((poolRef.current?.getBoundingClientRect().left ?? 0) - 12));
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [viewing]);
  // A click selects one fellow and shows their background; clicking them
  // again lets go. Shift-click adds or removes fellows, to move several.
  const toggle = (id: string, shift: boolean) => {
    if (shift) {
      const adding = !selected.includes(id);
      setSelected((s) => (adding ? [...s, id] : s.filter((x) => x !== id)));
      if (adding) setViewing(id);
      return;
    }
    const again = selected.length === 1 && selected[0] === id;
    setSelected(again ? [] : [id]);
    setViewing(again ? "" : id);
  };
  const drop = (to: string) => (e: React.DragEvent) => {
    e.preventDefault();
    setOver("");
    const tile = e.dataTransfer.getData(COHORT_DRAG);
    if (tile) return to !== POOL && reorder(tile, to);
    const id = e.dataTransfer.getData("text/plain");
    if (byId.has(id)) move(selected.includes(id) ? selected : [id], to);
  };
  // Dragging a cohort tile onto another puts it in that one's place.
  const reorder = (from: string, to: string) =>
    setPlan((p) => {
      const moving = p.groups.find((g) => g.key === from);
      if (!moving || from === to) return p;
      const rest = p.groups.filter((g) => g.key !== from);
      const at = rest.findIndex((g) => g.key === to);
      return { ...p, groups: [...rest.slice(0, at), moving, ...rest.slice(at)] };
    });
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
      const redated = !!firstMeetingFor(plan, g) && firstMeetingFor(plan, g) !== a.firstMeeting;
      return retimed || redated || a.track !== g.track || a.facilitatorIds.join() !== g.facilitatorIds.join() || storedNumbers[g.cohortId] !== String(g.number);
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
    setNote("");
    setConfirming("");
  }

  const q = query.trim().toLowerCase();
  const matches = (f: PlannerFellow) =>
    (!q || [f.name, f.major, f.track, f.year].some((s) => s.toLowerCase().includes(q))) && (!trackFilter.length || trackFilter.includes(f.track));
  const pool = plan.pool
    .map((id) => byId.get(id)!)
    .filter((f) => f && matches(f))
    .sort((a, b) => a.name.localeCompare(b.name));
  const changed = changes.moved + changes.created + changes.updated + plan.removed.length > 0;

  return (
    <div onKeyDown={(e) => e.key === "Escape" && setSelected([])}>
      {error && (
        <p className="mt-3 text-sm text-danger" role="alert">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
        <Chips label="Sessions last" size="sm" options={SESSION_LENGTHS} value={plan.length} onChange={(length) => setPlan((p) => ({ ...p, length }))} format={lengthLabel} />
        <Chips label="Up to this many per cohort" size="sm" options={SIZES} value={maxSize} onChange={setMaxSize} />
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">Sessions start from</span>
          <span className="flex items-center gap-2">
            <input
              type="date"
              className="field w-[150px] px-2.5 py-1 text-[13px]"
              value={plan.firstWeek ?? ""}
              onChange={(e) => setPlan((p) => ({ ...p, firstWeek: e.target.value || null }))}
            />
          </span>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">All start at or after</span>
          <span className="flex items-center gap-2">
            <input
              type="time"
              step={1800}
              className="field w-[130px] px-2.5 py-1 text-[13px]"
              value={plan.earliest === null ? "" : toHHMM(plan.earliest)}
              onChange={(e) => setPlan((p) => ({ ...p, earliest: e.target.value ? toMinutes(e.target.value) : null }))}
            />
            {plan.earliest !== null && (
              <button type="button" className="text-[12.5px] font-semibold text-muted hover:text-accent" onClick={() => setPlan((p) => ({ ...p, earliest: null }))}>
                Any time
              </button>
            )}
          </span>
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            aria-pressed={groupYears}
            onClick={() => setGroupYears((v) => !v)}
            title="When suggesting a matching, put 1st and 2nd years together, and 3rd and 4th years together, where times allow"
            className={`self-end border px-2.5 py-1 text-[12.5px] font-semibold ${groupYears ? "border-accent bg-accent text-white" : "border-line text-text-secondary hover:border-accent hover:text-accent"}`}
          >
            Y1–2 and Y3–4 together
          </button>
          <button
            type="button"
            aria-pressed={oneWeekend}
            onClick={() => setOneWeekend((v) => !v)}
            title="A facilitator's weekend cohorts all meet on the same day: Saturday or Sunday, not both"
            className={`self-end border px-2.5 py-1 text-[12.5px] font-semibold ${oneWeekend ? "border-accent bg-accent text-white" : "border-line text-text-secondary hover:border-accent hover:text-accent"}`}
          >
            Not both Sat and Sun
          </button>
          <button
            type="button"
            className="btn btn-yellow"
            onClick={() => setConfirming("suggest")}
            title="Picks each cohort's time, then places everyone who isn't pinned, hardest to place first, into the emptiest cohort of their track they can make. Pinned fellows stay with their facilitator."
          >
            Suggest a matching
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setConfirming("clear")} disabled={!unpinnedCount}>
            Clear unpinned
          </button>
          <span className="flex">
            <button type="button" className="btn btn-secondary rounded-r-none px-3" onClick={undo} disabled={!past.length} title="Undo (Ctrl or Cmd + Z)">
              ↶ Undo
            </button>
            <button type="button" className="btn btn-secondary -ml-px rounded-l-none px-3" onClick={redo} disabled={!future.length} title="Redo (Shift + Ctrl or Cmd + Z)">
              Redo ↷
            </button>
          </span>
          {note && <span className="text-[13.5px] text-text-secondary">{note}</span>}
        </div>
      </div>
      {tabActions &&
        createPortal(
          <>
            <span className={`text-[13px] ${saving.state === "error" ? "text-danger" : "text-muted"}`} aria-live="polite">
              {saving.state === "saving" ? "Saving…" : saving.state === "saved" ? "Draft saved" : saving.state === "error" ? `Not saved: ${saving.error}` : ""}
            </span>
            <button type="button" className="btn btn-danger px-3 py-1.5 text-[14px]" onClick={() => setConfirming("reset")} title="Clears your draft here. The cohorts in Airtable stay as they are.">
              Start over
            </button>
            <button type="button" className="btn btn-yellow px-3 py-1.5 text-[14px]" disabled={!changed} onClick={() => setConfirming("submit")}>
              Finalize cohorts
            </button>
          </>,
          tabActions,
        )}

      <div
        ref={columnsRef}
        style={{ "--columns-h": `${columnsHeight}px` } as React.CSSProperties}
        className="mt-6 grid items-start gap-5 lg:h-[var(--columns-h)] lg:grid-cols-[320px_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]"
      >
        <section
          {...dropTarget(POOL)}
          ref={poolRef}
          aria-label="Not in a cohort"
          data-pool
          className={`card relative flex max-h-[calc(100vh-7rem)] flex-col p-3 lg:h-full lg:max-h-none lg:rounded-b-none lg:border-b-0 ${over === POOL ? "ring-2 ring-accent" : ""} ${
            viewing && room >= 260 ? "rounded-l-none" : ""
          }`}
        >
          <div className="flex items-baseline justify-between gap-2 px-1">
            <h3 className="text-[16px] font-semibold">Not in a cohort</h3>
            <span className="text-[13px] text-muted tabular-nums">{pool.length === plan.pool.length ? plan.pool.length : `${pool.length} of ${plan.pool.length}`}</span>
          </div>
          <input type="search" className="field mt-2 px-3 py-1.5 text-[13.5px]" placeholder="Name, major, track or year" aria-label="Filter fellows" value={query} onChange={(e) => setQuery(e.target.value)} />
          {tracks.length > 1 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 px-1" role="group" aria-label="Show only a track">
              {tracks.map((t) => {
                const on = trackFilter.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={on}
                    title={t}
                    onClick={() => setTrackFilter((list) => (on ? list.filter((x) => x !== t) : [...list, t]))}
                    className={`border px-2.5 py-0.5 text-[12.5px] font-semibold ${on ? "border-accent bg-accent text-white" : "border-line text-text-secondary hover:border-accent hover:text-accent"}`}
                  >
                    {trackShort(t)}
                  </button>
                );
              })}
            </div>
          )}
          {selected.length > 1 && plan.pool.some((id) => !selected.includes(id)) && (
            <button type="button" className="mt-2 text-left text-[13px] font-semibold text-accent" onClick={() => move(selected, POOL)}>
              Move {selected.length} selected here
            </button>
          )}
          <ul className="mt-2 min-h-16 flex-1 space-y-1.5 overflow-y-auto overscroll-contain pr-1">
            {pool.map((f) => (
              <li key={f.id}>
                <FellowTile fellow={f} fit={fitPool(f)} selected={selected.includes(f.id)} onToggle={(shift) => toggle(f.id, shift)} />
              </li>
            ))}
            {pool.length === 0 && <li className="px-1 py-2 text-[13px] text-muted">{plan.pool.length ? "No one matches." : "Everyone is in a cohort."}</li>}
          </ul>
          {viewing && byId.has(viewing) && (
            <PersonPanel
              placement="attached"
              width={room >= 260 ? Math.min(360, room) : undefined}
              key={viewing}
              name={byId.get(viewing)!.name}
              background={byId.get(viewing)}
              onClose={() => setViewing("")}
            />
          )}
        </section>

        <div ref={cohortsRef} data-cohorts className="lg:h-full lg:overflow-y-auto lg:overscroll-contain lg:pr-2 lg:pb-20">
          <div className="grid gap-4 xl:grid-cols-2">
            {plan.groups.map((g, i) => (
              <GroupTile
                side={i % 2 ? "left" : "right"}
                first={firstMeetingFor(plan, g)}
                key={g.key}
                group={g}
                name={cohortName(g.number, g.track, g.facilitatorIds.map((id) => facilitator(id)?.name ?? ""))}
                fellows={g.fellowIds.map((id) => byId.get(id)!).filter(Boolean)}
                facilitators={facilitators}
                tracks={tracks}
                starts={startsFor(g)}
                clash={clashFor(g)}
                onBlockDay={(day) => setBlocked(g.facilitatorIds, (list) => [...list, [day, 0, 24 * 60]])}
                length={plan.length}
                fitIn={(f) => fitIn(g, f)}
                selected={selected}
                over={over === g.key}
                dropTarget={dropTarget(g.key)}
                onToggle={toggle}
                onMoveHere={() => move(selected, g.key)}
                onChange={(change) => setGroup(g.key, change)}
                onRemove={() => setRemoving(g)}
                unplaced={plan.pool.map((id) => byId.get(id)!).filter(Boolean)}
                onPinFellow={(id) => togglePin(g.key, id)}
                onRemoveFellow={(id) => move([id], POOL)}
                blocked={g.facilitatorIds.flatMap((id) => (plan.blocked[id] ?? []).map((b) => ({ id, b })))}
                onBlock={(s) => setBlocked(g.facilitatorIds, (list) => [...list, [s.day, s.start, s.start + plan.length]])}
                onUnblock={(id, b) => setBlocked([id], (list) => list.filter((x) => x.join() !== b.join()))}
                onHover={(s) => setHover(s ? { ...s, key: g.key } : null)}
                onPoint={(on) => setHoverGroup((k) => (on ? g.key : k === g.key ? "" : k))}
                pinned={pinned === g.key}
                onPin={() => setPinned((k) => (k === g.key ? "" : g.key))}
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
          <button type="button" className="btn btn-danger" onClick={() => removing && removeCohort(removing)}>
            Yes, delete it
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setRemoving(null)}>
            Keep it
          </button>
        </div>
      </Sheet>

      <Sheet open={confirming === "suggest"} onClose={() => setConfirming("")} title="Suggest a matching?">
        <p className="text-[15px]">
          Everyone who isn&apos;t pinned is placed again, and each cohort with a facilitator gets a new meeting time, including times you picked. Pinned fellows
          stay with their facilitator, and locked cohorts aren&apos;t touched. You can undo it straight after.
        </p>
        <div className="mt-5 flex gap-3">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              suggest();
              setConfirming("");
            }}
          >
            Yes, suggest
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setConfirming("")}>
            Cancel
          </button>
        </div>
      </Sheet>

      <Sheet open={confirming === "clear"} onClose={() => setConfirming("")} title="Clear unpinned fellows?">
        <p className="text-[15px]">
          {unpinnedCount === 1 ? "1 fellow goes" : `${unpinnedCount} fellows go`} back to &quot;Not in a cohort&quot;. Pinned fellows, locked cohorts, facilitators,
          tracks and times stay. You can undo it straight after.
        </p>
        <div className="mt-5 flex gap-3">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              clearUnpinned();
              setConfirming("");
            }}
          >
            Yes, clear them
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setConfirming("")}>
            Cancel
          </button>
        </div>
      </Sheet>

      <Sheet open={confirming === "reset"} onClose={() => setConfirming("")} title="Start over?">
        <p className="text-[15px]">
          This throws away your draft in Make cohorts and starts again from the cohorts as they are in Airtable. The current cohorts themselves don&apos;t change.
        </p>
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
const YEAR_STYLES = ["bg-amber/10", "bg-amber/20", "bg-plum-light/10", "bg-plum-light/20"];
function yearTag(year: string) {
  if (!year) return null;
  const n = /^(\d)(st|nd|rd|th) year/i.exec(year)?.[1];
  if (n) return { label: `Y${n}`, style: YEAR_STYLES[Math.min(Number(n), 4) - 1] };
  if (/grad/i.test(year)) return { label: "Grad", style: "bg-live/15" };
  if (/not a u of t/i.test(year)) return { label: "Not UofT", style: "bg-black/[0.05]" };
  return { label: year, style: "bg-black/[0.05]" };
}

function FellowTile({
  fellow,
  fit,
  otherTrack = false,
  selected,
  onToggle,
  pinned = false,
  onPin,
  onRemove,
}: {
  fellow: PlannerFellow;
  fit: Fit;
  otherTrack?: boolean;
  selected: boolean;
  onToggle: (shift: boolean) => void;
  pinned?: boolean;
  onPin?: () => void;
  onRemove?: () => void;
}) {
  const year = yearTag(fellow.year);
  return (
    <div className="group relative">
    <button
      type="button"
      draggable
      onDragStart={(e) => e.dataTransfer.setData("text/plain", fellow.id)}
      onClick={(e) => onToggle(e.shiftKey)}
      aria-pressed={selected}
      title={fellow.timetable || "No availability given"}
      className={`block w-full cursor-grab rounded-[10px] border px-2.5 py-1.5 text-left active:cursor-grabbing ${onRemove ? "pr-12" : onPin ? "pr-7" : ""} ${fit ? FIT_STYLE[fit] : "border-line bg-card"} ${
        selected ? "ring-2 ring-accent" : ""
      }`}
    >
      <span className="flex items-center gap-1.5">
        <span className="min-w-0 truncate text-[13.5px] font-semibold">{fellow.name}</span>
        {year && (
          <span title={fellow.year} className={`shrink-0 rounded-full px-1.5 text-[11px] leading-[18px] font-medium text-text-secondary ${year.style}`}>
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
    {onPin && (
      <button
        type="button"
        onClick={onPin}
        aria-pressed={pinned}
        aria-label={pinned ? `Unpin ${fellow.name}` : `Pin ${fellow.name} to this facilitator`}
        title={pinned ? "Pinned to this facilitator. Click to unpin." : "Pin to this facilitator"}
        className={`absolute top-1.5 rounded-full p-0.5 ${onRemove ? "right-6" : "right-1.5"} ${
          pinned ? "text-accent" : "text-muted opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-accent"
        }`}
      >
        <PinIcon filled={pinned} />
      </button>
    )}
    {onRemove && (
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Take ${fellow.name} out of this cohort`}
        title="Back to Not in a cohort"
        className="absolute top-1 right-1.5 rounded-full px-1 text-[16px] leading-none text-muted opacity-0 group-hover:opacity-100 hover:text-danger focus:opacity-100"
      >
        ×
      </button>
    )}
    </div>
  );
}

function LockIcon({ locked }: { locked: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 20 20" aria-hidden>
      <rect x="4" y="9" width="12" height="9" rx="2" fill={locked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" />
      <path d={locked ? "M7 9V6a3 3 0 0 1 6 0v3" : "M7 9V6a3 3 0 0 1 5.8-1"} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function PinIcon({ filled }: { filled: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 20 20" aria-hidden>
      <path d="M7 2h6l-1 5 3 3v1H5v-1l3-3zM10 11v7" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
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
  unplaced,
  onHover,
  onPoint,
  pinned,
  onPin,
  onPinFellow,
  onRemoveFellow,
  blocked,
  onBlock,
  onUnblock,
  clash,
  onBlockDay,
  side,
  first,
}: {
  // Which way the list of times opens on wide screens, so no tile moves.
  side: "left" | "right";
  // Its first session date, from its own date or the plan's first week.
  first: string | null;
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
  onToggle: (id: string, shift: boolean) => void;
  onMoveHere: () => void;
  onChange: (change: Partial<PlanGroup>) => void;
  onRemove: () => void;
  unplaced: PlannerFellow[];
  onHover: (s: Start | null) => void;
  onPoint: (on: boolean) => void;
  pinned: boolean;
  onPin: () => void;
  onPinFellow: (id: string) => void;
  onRemoveFellow: (id: string) => void;
  blocked: { id: string; b: [number, number, number] }[];
  onBlock: (s: Start) => void;
  onUnblock: (facilitatorId: string, b: [number, number, number]) => void;
  clash: string;
  onBlockDay: (day: number) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  // Picking the cohort's current time again clears it.
  const pick = (s: Start) => onChange(group.day === s.day && group.start === s.start ? { day: null, start: null } : { day: s.day, start: s.start });
  const firstNames = group.facilitatorIds.map((id) => facilitators.find((f) => f.id === id)?.name.split(" ")[0]).filter(Boolean).join(" and ");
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
    <section
      {...dropTarget}
      onMouseEnter={() => onPoint(true)}
      onMouseLeave={() => onPoint(false)}
      onClick={(e) => !(e.target as Element).closest("button, a, input, label") && onPin()}
      data-cohort
      aria-label={name}
      className={`card relative grid gap-4 p-4 ${expanded ? "md:grid-cols-[1fr_280px] xl:grid-cols-1" : ""} ${over ? "ring-2 ring-accent" : pinned ? "ring-2 ring-accent/40" : group.locked ? "border-accent/40" : ""}`}
    >
      <div className="flex min-w-0 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h3 className="mr-auto flex items-center gap-1.5 text-[16px] font-semibold">
          <span
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData(COHORT_DRAG, group.key);
              e.dataTransfer.effectAllowed = "move";
            }}
            title="Drag to move this cohort"
            aria-hidden
            className="cursor-grab px-0.5 text-[15px] leading-none text-muted/70 hover:text-accent active:cursor-grabbing"
          >
            ⠿
          </span>
          {name}
          <button
            type="button"
            onClick={() => onChange({ locked: !group.locked })}
            aria-pressed={group.locked}
            aria-label={group.locked ? `Unlock ${name}` : `Lock ${name}`}
            title={group.locked ? "Locked: Suggest a matching and Clear unpinned leave it alone. Click to unlock." : "Lock, so Suggest a matching and Clear unpinned leave it alone"}
            className={`rounded-full p-0.5 ${group.locked ? "text-accent" : "text-muted/60 hover:text-accent"}`}
          >
            <LockIcon locked={group.locked} />
          </button>
        </h3>
        {tracks.length > 1 && (
          <div className="flex rounded-full border border-line" role="radiogroup" aria-label={`Track for ${name}`}>
            {tracks.map((t) => {
              const preferredBy = facilitators.filter((p) => group.facilitatorIds.includes(p.id) && prefersTrack(p.preferences, t)).map((p) => p.name.split(" ")[0]);
              return (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={group.track === t}
                  title={preferredBy.length ? `${t}. ${preferredBy.join(" and ")} prefer${preferredBy.length === 1 ? "s" : ""} this track.` : t}
                  onClick={() => onChange({ track: t })}
                  className={`rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold ${group.track === t ? "bg-accent text-white" : "text-muted hover:text-accent"}`}
                >
                  {preferredBy.length > 0 && <span aria-hidden className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-live/50 align-middle" />}
                  {trackShort(t)}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <p className="mt-1 flex items-center gap-3 text-[13px] tabular-nums">
        <span className="text-muted">{fellows.length === 1 ? "1 fellow" : `${fellows.length} fellows`}</span>
        {group.earliest !== null && <span className="text-muted">from {timeLabel(group.earliest)}</span>}
        {first && <span className="text-muted">first {shortDate(first)}</span>}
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

      <button
        type="button"
        aria-expanded={expanded}
        disabled={!group.facilitatorIds.length}
        onClick={() => setExpanded((e) => !e)}
        title={offList ? "Outside the facilitator's times" : `Times ${firstNames} ${group.facilitatorIds.length > 1 ? "are all" : "is"} free`}
        className={`mt-2 inline-flex items-center gap-1.5 self-start rounded-full bg-amber-mist px-3 py-1 text-[13px] font-semibold text-plum-deep hover:bg-amber/40 disabled:bg-black/[0.05] disabled:font-medium disabled:text-muted ${
          offList || clash ? "ring-1 ring-danger" : ""
        }`}
      >
        {!group.facilitatorIds.length
          ? "Pick a facilitator first"
          : group.day !== null && group.start !== null
            ? slotLabel(group.day, group.start, length)
            : "Pick a time"}
        {group.facilitatorIds.length > 0 && <span aria-hidden>{expanded ? "‹" : "›"}</span>}
      </button>

      {clash && <p className="mt-1 text-[12.5px] font-semibold text-danger">{clash}</p>}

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
                onClick={() => pick(s)}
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

      {selected.length > 1 && !selected.every((id) => group.fellowIds.includes(id)) && (
        <button type="button" className="mt-3 text-left text-[13px] font-semibold text-accent" onClick={onMoveHere}>
          Move {selected.length} selected here
        </button>
      )}
      <ul className="mt-3 grid min-h-16 flex-1 content-start gap-1.5 sm:grid-cols-2">
        {fellows.map((f) => (
          <li key={f.id}>
            <FellowTile
              fellow={f}
              fit={fitIn(f)}
              otherTrack={!!group.track && !!f.track && f.track !== group.track}
              selected={selected.includes(f.id)}
              onToggle={(shift) => onToggle(f.id, shift)}
              pinned={group.pinnedIds.includes(f.id)}
              onPin={() => onPinFellow(f.id)}
              onRemove={() => onRemoveFellow(f.id)}
            />
          </li>
        ))}
        {fellows.length === 0 && <li className="text-[13px] text-muted sm:col-span-2">Drag fellows here.</li>}
      </ul>
      <button type="button" className="mt-3 self-start text-[12.5px] font-semibold text-muted hover:text-danger" onClick={onRemove}>
        Delete this cohort
      </button>
      </div>
      {expanded && (
        <TimeList
          side={side}
          earliest={group.earliest}
          firstMeeting={first}
          ownFirst={group.firstMeeting !== null}
          onFirstMeeting={(firstMeeting) => onChange({ firstMeeting })}
          onEarliest={(earliest) => onChange({ earliest })}
          starts={starts}
          length={length}
          fellows={fellows}
          unplaced={unplaced}
          current={group.day !== null && group.start !== null ? { day: group.day, start: group.start } : null}
          onHover={onHover}
          onPick={pick}
          onBlock={onBlock}
          onBlockDay={onBlockDay}
          blocked={blocked.map(({ id, b }) => ({
            key: `${id}:${b.join()}`,
            label: `${b[1] === 0 && b[2] === 24 * 60 ? `${DAY_NAMES[b[0]]}, all day` : `${DAYS[b[0]]} ${timeLabel(b[1])} to ${timeLabel(b[2])}`}${group.facilitatorIds.length > 1 ? `, ${facilitators.find((f) => f.id === id)?.name.split(" ")[0] ?? ""}` : ""}`,
            onUnblock: () => onUnblock(id, b),
          }))}
          onClose={() => {
            setExpanded(false);
            onHover(null);
          }}
        />
      )}
    </section>
  );
}

// Every time the cohort's facilitators are all free, by day. Hovering one
// lights up the cohort's fellows, and everyone not in a cohort, for that
// time; clicking picks it.
function TimeList({
  starts,
  length,
  fellows,
  unplaced,
  current,
  onHover,
  onPick,
  onBlock,
  onBlockDay,
  blocked,
  onClose,
  side,
  earliest,
  onEarliest,
  firstMeeting,
  ownFirst,
  onFirstMeeting,
}: {
  firstMeeting: string | null;
  ownFirst: boolean;
  onFirstMeeting: (date: string | null) => void;
  side: "left" | "right";
  earliest: number | null;
  onEarliest: (minutes: number | null) => void;
  onBlock: (s: Start) => void;
  onBlockDay: (day: number) => void;
  blocked: { key: string; label: string; onUnblock: () => void }[];
  starts: Start[];
  length: number;
  fellows: PlannerFellow[];
  unplaced: PlannerFellow[];
  current: Start | null;
  onHover: (s: Start | null) => void;
  onPick: (s: Start) => void;
  onClose: () => void;
}) {
  const can = (list: PlannerFellow[], s: Start) => list.filter((f) => fits(f.availability, s.day, s.start, length)).length;
  const days = [...new Set(starts.map((s) => s.day))];
  return (
    <div
      className={`slide-in min-w-0 border-t border-line pt-3 md:border-t-0 md:border-l md:pt-0 md:pl-4 xl:absolute xl:top-0 xl:z-20 xl:max-h-[min(640px,calc(100vh-10rem))] xl:w-[300px] xl:overflow-y-auto xl:rounded-[16px] xl:border xl:border-line xl:bg-card xl:p-4 xl:shadow-[0_10px_30px_rgba(27,6,48,0.14)] ${
        side === "right" ? "xl:left-[calc(100%+0.75rem)]" : "xl:right-[calc(100%+0.75rem)]"
      }`}
      onMouseLeave={() => onHover(null)}
    >
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[12px] font-semibold tracking-[0.06em] text-muted uppercase">Times that work</p>
        <button type="button" className="text-[13px] font-semibold text-muted hover:text-accent" onClick={onClose} aria-label="Hide times">
          ‹ Hide
        </button>
      </div>
      <label className="mt-2 flex items-center gap-2 text-[13px]">
        <span className="font-semibold">Start at or after</span>
        <input
          type="time"
          step={1800}
          className="field w-[118px] px-2 py-0.5 text-[13px]"
          value={earliest === null ? "" : toHHMM(earliest)}
          onChange={(e) => onEarliest(e.target.value ? toMinutes(e.target.value) : null)}
        />
        {earliest !== null && (
          <button type="button" className="text-[12px] font-semibold text-muted hover:text-accent" onClick={() => onEarliest(null)}>
            Any
          </button>
        )}
      </label>
      <label className="mt-2 flex items-center gap-2 text-[13px]">
        <span className="font-semibold">First meeting</span>
        <input type="date" className="field w-[150px] px-2 py-0.5 text-[13px]" value={firstMeeting ?? ""} onChange={(e) => onFirstMeeting(e.target.value || null)} />
        {ownFirst && (
          <button type="button" className="text-[12px] font-semibold text-muted hover:text-accent" onClick={() => onFirstMeeting(null)} title="Go back to the start date set for all cohorts">
            Reset
          </button>
        )}
      </label>
      {starts.length === 0 && <p className="mt-2 text-[13px] text-muted">No time works for every facilitator.</p>}
      <div className="mt-2 max-h-[520px] space-y-3 overflow-y-auto pr-1 pl-5 xl:max-h-none xl:overflow-visible">
        {days.map((day) => (
          <div key={day}>
            <p className="group/day flex items-center justify-between text-[13px] font-semibold">
              {DAY_NAMES[day]}
              <button
                type="button"
                onClick={() => {
                  onHover(null);
                  onBlockDay(day);
                }}
                title={`Block off all of ${DAY_NAMES[day]} for the facilitator while planning`}
                className="text-[12px] font-semibold text-muted opacity-0 group-hover/day:opacity-100 hover:text-danger focus:opacity-100"
              >
                ⊘ Block day
              </button>
            </p>
            <ul className="mt-1 space-y-0.5">
              {starts
                .filter((s) => s.day === day)
                .map((s) => {
                  const green = can(fellows, s);
                  const on = current?.day === s.day && current.start === s.start;
                  return (
                    <li key={s.start} className="group/time relative">
                      <button
                        type="button"
                        title={on ? "Click again to clear the time" : slotLabel(s.day, s.start, length)}
                        onMouseEnter={() => onHover(s)}
                        onFocus={() => onHover(s)}
                        onBlur={() => onHover(null)}
                        onClick={() => onPick(s)}
                        aria-pressed={on}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-[13px] tabular-nums ${on ? "bg-accent text-white" : "hover:bg-paper"}`}
                      >
                        <span>
                          {timeLabel(s.start)} to {timeLabel(s.start + length)}
                        </span>
                        <span className="flex shrink-0 items-center gap-2 text-[12px]">
                          <span className={on ? "" : "text-live"}>{green} ✓</span>
                          <span className={on ? "" : "text-danger"}>{fellows.length - green} ✗</span>
                          <span className={on ? "" : "text-muted"} title="Fellows not in a cohort who can make it">
                            +{can(unplaced, s)}
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onHover(null);
                          onBlock(s);
                        }}
                        title="Block this time off for the facilitator while planning"
                        aria-label={`Block ${slotLabel(s.day, s.start, length)}`}
                        className="absolute top-1/2 -left-5 -translate-y-1/2 rounded-full px-1 text-[13px] leading-none text-muted opacity-0 group-hover/time:opacity-100 hover:text-danger focus:opacity-100"
                      >
                        ⊘
                      </button>
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
      </div>
      {blocked.length > 0 && (
        <div className="mt-3">
          <p className="text-[12px] font-semibold tracking-[0.06em] text-muted uppercase">Blocked off</p>
          <ul className="mt-1 space-y-0.5">
            {blocked.map((b) => (
              <li key={b.key} className="flex items-center justify-between gap-2 px-2 text-[13px] text-text-secondary">
                <span className="line-through decoration-muted">{b.label}</span>
                <button type="button" onClick={b.onUnblock} className="text-[12px] font-semibold text-muted hover:text-accent">
                  Unblock
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-2 text-[12px] text-muted">✓ and ✗ count this cohort. + counts fellows not in a cohort who can make it. ⊘ blocks a time off.</p>
    </div>
  );
}
