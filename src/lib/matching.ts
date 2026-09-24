// Suggesting a matching for the cohort planner. Only a suggestion: it fills
// the draft, which the admin can adjust or undo before finalizing.
//
// 1. Every cohort with a facilitator but no time gets one. Cohorts with the
//    fewest possible times choose first, each taking the time the most
//    same-track fellows can make, counting a fellow less if an earlier
//    cohort already has a time they can make.
// 2. Fellows not yet in a cohort are placed with the fewest options first
//    (they're the hardest to place), each into the emptiest cohort of their
//    track whose time they can make, up to the size limit.
// Fellows already in a cohort stay where they are.

import { fits, startTimes, type Availability } from "./availability";
import type { Plan } from "./plan";

type Person = { id: string; track: string; availability: Availability };

const sameTrack = (a: string, b: string) => !a || !b || a === b;

export function suggestMatching(plan: Plan, fellows: Person[], facilitators: Omit<Person, "track">[], maxSize: number) {
  const byId = new Map(fellows.map((f) => [f.id, f]));
  const facilitator = new Map(facilitators.map((f) => [f.id, f]));
  const groups = plan.groups.map((g) => ({ ...g, fellowIds: [...g.fellowIds] }));
  const len = plan.length;
  const startsFor = (ids: string[]) => {
    const [first, ...rest] = ids.map((id) => facilitator.get(id)).filter((f) => !!f);
    if (!first) return [];
    return startTimes(first.availability, len).filter((s) => rest.every((f) => fits(f.availability, s.day, s.start, len)));
  };

  const pool = plan.pool.map((id) => byId.get(id)).filter((f): f is Person => !!f);
  const claimed = new Map<string, number>();
  const claim = (g: (typeof groups)[number]) => {
    for (const f of [...pool, ...g.fellowIds.map((id) => byId.get(id)!)]) {
      if (f && sameTrack(f.track, g.track) && fits(f.availability, g.day!, g.start!, len)) claimed.set(f.id, (claimed.get(f.id) ?? 0) + 1);
    }
  };
  groups.filter((g) => g.day !== null && g.start !== null).forEach(claim);

  const untimed = groups
    .filter((g) => g.facilitatorIds.length && (g.day === null || g.start === null))
    .map((g) => ({ g, starts: startsFor(g.facilitatorIds) }))
    .sort((a, b) => a.starts.length - b.starts.length);
  for (const { g, starts } of untimed) {
    const candidates = [...pool, ...g.fellowIds.map((id) => byId.get(id)!)].filter((f) => f && sameTrack(f.track, g.track));
    let best: { day: number; start: number } | null = null;
    let bestScore = 0;
    for (const s of starts) {
      const score = candidates.reduce((sum, f) => sum + (fits(f.availability, s.day, s.start, len) ? 1 / (1 + (claimed.get(f.id) ?? 0)) : 0), 0);
      if (score > bestScore) [best, bestScore] = [s, score];
    }
    if (best) {
      g.day = best.day;
      g.start = best.start;
      claim(g);
    }
  }

  const timed = groups.filter((g) => g.day !== null && g.start !== null);
  const options = (f: Person) => timed.filter((g) => sameTrack(f.track, g.track) && fits(f.availability, g.day!, g.start!, len));
  const left: string[] = [];
  for (const f of [...pool].sort((a, b) => options(a).length - options(b).length)) {
    const open = options(f).filter((g) => g.fellowIds.length < maxSize);
    if (!open.length) {
      left.push(f.id);
      continue;
    }
    open.sort((a, b) => a.fellowIds.length - b.fellowIds.length)[0].fellowIds.push(f.id);
  }
  return { plan: { ...plan, groups, pool: left }, placed: pool.length - left.length };
}
