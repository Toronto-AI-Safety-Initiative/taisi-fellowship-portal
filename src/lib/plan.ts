// The cohort planner's draft: which fellows go in which cohort, who
// facilitates it and when it meets. Autosaved while an admin works on it and
// written to Airtable only when they press Submit.

// `cohortId` is "" for a cohort that doesn't exist in Airtable yet. `day` is
// 0 for Monday; `start` is minutes after midnight.
// `track` is the application track it's for.
export type PlanGroup = {
  key: string;
  cohortId: string;
  track: string;
  facilitatorIds: string[];
  day: number | null;
  start: number | null;
  fellowIds: string[];
};
// `length` is how long sessions run, in minutes. `pool` is everyone not yet
// in a cohort.
export type Plan = { length: number; groups: PlanGroup[]; pool: string[] };

export const SESSION_LENGTHS = [60, 90, 120, 150, 180];

// "HH:MM" <-> minutes after midnight, as cohorts store their times.
export const toMinutes = (hhmm: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
export const toHHMM = (minutes: number) => `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

// Keeps only what's valid against the current roster, and puts anyone the
// plan doesn't mention where Airtable has them.
export function reconcile(
  raw: unknown,
  fallback: Plan,
  fellowIds: Set<string>,
  isFacilitator: (id: string) => boolean,
  cohortIds: Set<string>,
): Plan {
  const v = raw && typeof raw === "object" ? (raw as Partial<Plan>) : null;
  if (!v || !Array.isArray(v.groups)) return fallback;
  const seen = new Set<string>();
  const take = (ids: unknown) =>
    (Array.isArray(ids) ? ids : []).filter((id): id is string => typeof id === "string" && fellowIds.has(id) && !seen.has(id) && !!seen.add(id));
  const groups: PlanGroup[] = [];
  for (const g of v.groups) {
    if (!g || typeof g !== "object") continue;
    const cohortId = typeof g.cohortId === "string" && cohortIds.has(g.cohortId) ? g.cohortId : "";
    if (cohortId && groups.some((x) => x.cohortId === cohortId)) continue;
    groups.push({
      key: typeof g.key === "string" && g.key ? g.key : cohortId || `new-${groups.length}`,
      cohortId,
      track: typeof g.track === "string" ? g.track.slice(0, 100) : "",
      facilitatorIds: (Array.isArray(g.facilitatorIds) ? g.facilitatorIds : []).filter((id) => typeof id === "string" && isFacilitator(id)),
      day: Number.isInteger(g.day) && g.day! >= 0 && g.day! <= 6 ? g.day! : null,
      start: Number.isInteger(g.start) && g.start! >= 0 && g.start! < 24 * 60 ? g.start! : null,
      fellowIds: take(g.fellowIds),
    });
  }
  // Cohorts added in Airtable since the draft was saved.
  for (const g of fallback.groups) if (!groups.some((x) => x.cohortId === g.cohortId)) groups.push({ ...g, fellowIds: take(g.fellowIds) });
  const pool = take(v.pool);
  // Fellows added since: where Airtable has them, or the pool.
  for (const g of fallback.groups) {
    const into = groups.find((x) => x.cohortId === g.cohortId)!;
    into.fellowIds.push(...take(g.fellowIds));
  }
  pool.push(...take(fallback.pool));
  const length = SESSION_LENGTHS.includes(v.length as number) ? (v.length as number) : fallback.length;
  return { length, groups, pool };
}

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

type RosterLike = {
  fellows: { id: string; cohortIds: string[] }[];
  cohorts: { id: string; track: string; facilitatorIds: string[]; meeting: { day: string; start: string; end: string } }[];
};

// The plan as things stand in Airtable, the starting point with no draft.
export function planFromRoster(roster: RosterLike): Plan {
  const lengths = roster.cohorts.map((c) => (toMinutes(c.meeting.end) ?? 0) - (toMinutes(c.meeting.start) ?? 0)).filter((l) => SESSION_LENGTHS.includes(l));
  return {
    length: lengths[0] ?? 120,
    groups: roster.cohorts.map((c) => {
      const day = DAY_NAMES.indexOf(c.meeting.day);
      return {
        key: c.id,
        cohortId: c.id,
        track: c.track,
        facilitatorIds: c.facilitatorIds,
        day: day >= 0 ? day : null,
        start: toMinutes(c.meeting.start),
        fellowIds: roster.fellows.filter((f) => f.cohortIds[0] === c.id).map((f) => f.id),
      };
    }),
    pool: roster.fellows.filter((f) => !roster.cohorts.some((c) => c.id === f.cohortIds[0])).map((f) => f.id),
  };
}

// Facilitators are checked only for the shape of their record id: the roster
// is cached for a minute, and a facilitator who just signed up should still
// be assignable. Airtable refuses ids that don't exist.
export function planFromDraft(draft: unknown, roster: RosterLike) {
  return reconcile(
    draft,
    planFromRoster(roster),
    new Set(roster.fellows.map((f) => f.id)),
    (id) => /^rec[A-Za-z0-9]{14}$/.test(id),
    new Set(roster.cohorts.map((c) => c.id)),
  );
}
