// Suggesting a matching for the cohort planner. Only a suggestion: it fills
// the draft, which the admin can adjust or undo before finalizing.
//
// Pinned fellows stay with their cohort's facilitator. Everyone else in a
// cohort with a facilitator goes back into the pool, then:
// 1. Each such cohort gets a time. Cohorts with the fewest possible times
//    choose first, each taking the time the most same-track fellows can
//    make. Its pinned fellows count far more than anyone else, and a fellow
//    counts less if an earlier cohort already has a time they can make.
// 2. The pool is placed with the fewest options first (they're the hardest
//    to place), each into the emptiest cohort of their track whose time they
//    can make, up to the size limit. With `groupYears`, a fellow avoids
//    cohorts leaning toward the other year band (1st and 2nd years together,
//    3rd and 4th together) while there's room elsewhere.
// Locked cohorts, and cohorts without a facilitator, are left as they are.
// A facilitator with more than one cohort never gets two sessions that
// overlap, or come within BREAK minutes of each other: each time chosen is
// taken out of their availability, with that margin either side. With
// `oneWeekend`, a facilitator's weekend cohorts all meet on the same day:
// Saturday or Sunday, not both.

import { fits, startTimes, subtract, type Availability } from "./availability";
import { BREAK, earliestFor, type Plan } from "./plan";

type Fellow = { id: string; track: string; year: string; availability: Availability };
type Facilitator = { id: string; availability: Availability };

const PINNED_WEIGHT = 10;
const sameTrack = (a: string, b: string) => !a || !b || a === b;

// "early" for 1st and 2nd years, "late" for 3rd and 4th, "" for anyone
// else (grad students, people outside the university).
export const yearBand = (year: string) => {
  const n = Number(/^(\d)(st|nd|rd|th) year/i.exec(year)?.[1]);
  return n === 1 || n === 2 ? "early" : n === 3 || n === 4 ? "late" : "";
};

export const WEEKEND = [5, 6];

// Meeting on one weekend day rules out the other, as a blocked full day.
export const otherWeekendDay = (day: number): [number, number, number][] =>
  WEEKEND.includes(day) ? WEEKEND.filter((d) => d !== day).map((d) => [d, 0, 24 * 60] as [number, number, number]) : [];

export function suggestMatching(
  plan: Plan,
  fellows: Fellow[],
  facilitators: Facilitator[],
  maxSize: number,
  { groupYears = false, oneWeekend = false } = {},
) {
  const byId = new Map(fellows.map((f) => [f.id, f]));
  const facilitator = new Map(facilitators.map((f) => [f.id, f]));
  const len = plan.length;
  // Sessions each facilitator already has, so their cohorts don't overlap.
  const taken = new Map<string, [number, number, number][]>();
  const book = (g: { facilitatorIds: string[]; day: number | null; start: number | null }) => {
    if (g.day === null || g.start === null) return;
    for (const id of g.facilitatorIds) {
      const more: [number, number, number][] = [[g.day, Math.max(0, g.start - BREAK), g.start + len + BREAK]];
      if (oneWeekend) more.push(...otherWeekendDay(g.day));
      taken.set(id, [...(taken.get(id) ?? []), ...more]);
    }
  };
  const startsFor = (g: Plan["groups"][number]) => {
    const floor = earliestFor(plan, g);
    const free = g.facilitatorIds
      .map((id) => facilitator.get(id))
      .filter((f) => !!f)
      .map((f) => subtract(f.availability, taken.get(f.id) ?? []));
    const [first, ...rest] = free;
    if (!first) return [];
    return startTimes(first, len).filter((s) => s.start >= floor && rest.every((a) => fits(a, s.day, s.start, len)));
  };

  const poolIds = [...plan.pool];
  const groups = plan.groups.map((g) => {
    if (g.locked || !g.facilitatorIds.length) return { ...g, fellowIds: [...g.fellowIds] };
    poolIds.push(...g.fellowIds.filter((id) => !g.pinnedIds.includes(id)));
    return { ...g, fellowIds: [...g.pinnedIds], day: null as number | null, start: null as number | null };
  });
  const pool = poolIds.map((id) => byId.get(id)).filter((f): f is Fellow => !!f);

  groups.filter((g) => g.locked).forEach(book);
  const claimed = new Map<string, number>();
  const withFacilitator = groups
    .filter((g) => !g.locked && g.facilitatorIds.length)
    .map((g) => ({ g, starts: startsFor(g) }))
    .sort((a, b) => a.starts.length - b.starts.length);
  for (const { g } of withFacilitator) {
    const starts = startsFor(g);
    const pinned = g.fellowIds.map((id) => byId.get(id)).filter((f): f is Fellow => !!f);
    const candidates = pool.filter((f) => sameTrack(f.track, g.track));
    let best: { day: number; start: number } | null = null;
    let bestScore = 0;
    for (const s of starts) {
      const can = (f: Fellow) => fits(f.availability, s.day, s.start, len);
      const score =
        pinned.filter(can).length * PINNED_WEIGHT + candidates.reduce((sum, f) => sum + (can(f) ? 1 / (1 + (claimed.get(f.id) ?? 0)) : 0), 0);
      if (score > bestScore) [best, bestScore] = [s, score];
    }
    if (!best) continue;
    g.day = best.day;
    g.start = best.start;
    book(g);
    for (const f of candidates) if (fits(f.availability, best.day, best.start, len)) claimed.set(f.id, (claimed.get(f.id) ?? 0) + 1);
  }

  const timed = groups.filter((g) => !g.locked && g.facilitatorIds.length && g.day !== null && g.start !== null);
  const options = (f: Fellow) => timed.filter((g) => sameTrack(f.track, g.track) && fits(f.availability, g.day!, g.start!, len));
  const left: string[] = poolIds.filter((id) => !byId.has(id));
  for (const f of [...pool].sort((a, b) => options(a).length - options(b).length)) {
    const open = options(f).filter((g) => g.fellowIds.length < maxSize);
    if (!open.length) {
      left.push(f.id);
      continue;
    }
    // How much more of this fellow's year band a cohort has than the other band.
    const band = groupYears ? yearBand(f.year) : "";
    const lean = (g: (typeof open)[number]) => {
      if (!band) return 0;
      const bands = g.fellowIds.map((id) => yearBand(byId.get(id)?.year ?? ""));
      return bands.filter((b) => b === band).length - bands.filter((b) => b && b !== band).length;
    };
    // Cohorts not leaning toward the other band first, the emptiest of
    // those, so cohorts stay even; the rest only if there's no other room.
    const against = (g: (typeof open)[number]) => (lean(g) < 0 ? 1 : 0);
    open.sort((a, b) => against(a) - against(b) || a.fellowIds.length - b.fellowIds.length)[0].fellowIds.push(f.id);
  }
  return { plan: { ...plan, groups, pool: left }, placed: pool.length - (left.length - poolIds.filter((id) => !byId.has(id)).length), total: pool.length };
}
