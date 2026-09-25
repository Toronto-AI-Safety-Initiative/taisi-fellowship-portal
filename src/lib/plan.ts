// The cohort planner's draft: which fellows go in which cohort, who
// facilitates it and when it meets. Autosaved while an admin works on it and
// written to Airtable only when they press Finalize.

// `cohortId` is "" for a cohort that doesn't exist in Airtable yet. `number`
// names it ("3 - AISF - Annie") and is stored as its Group name. `track` is
// the application track it's for. `day` is 0 for Monday; `start` is minutes
// after midnight. `pinnedIds` are fellows pinned to this cohort's
// facilitator, whom "Suggest a matching" leaves in place. A `locked` cohort
// is left entirely alone by "Suggest a matching" and "Clear unpinned".
export type PlanGroup = {
  key: string;
  cohortId: string;
  number: number | null;
  track: string;
  facilitatorIds: string[];
  day: number | null;
  start: number | null;
  fellowIds: string[];
  pinnedIds: string[];
  locked: boolean;
  // The earliest this cohort may start (minutes after midnight), or null.
  earliest: number | null;
  // Its first session ("YYYY-MM-DD") if set for this cohort; otherwise its
  // meeting day on or after the plan's start date.
  firstMeeting: string | null;
};
// `length` is how long sessions run, in minutes. `pool` is everyone not yet
// in a cohort. `removed` is existing cohorts to delete from Airtable.
// `blocked` is times taken out of each facilitator's availability for
// planning: facilitator id to [day, start, end] stretches. `earliest` is
// the earliest any session may start (minutes after midnight), or null;
// each cohort can also have its own.
export type Plan = {
  length: number;
  groups: PlanGroup[];
  pool: string[];
  removed: string[];
  blocked: Record<string, [number, number, number][]>;
  earliest: number | null;
  // The date sessions start from ("YYYY-MM-DD"), or null.
  firstWeek: string | null;
};

export const SESSION_LENGTHS = [60, 90, 120, 150, 180];

// The least time between two sessions the same facilitator runs, in minutes.
export const BREAK = 30;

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
      number: Number.isInteger(g.number) && g.number! > 0 && g.number! < 1000 ? g.number! : null,
      track: typeof g.track === "string" ? g.track.slice(0, 100) : "",
      facilitatorIds: (Array.isArray(g.facilitatorIds) ? g.facilitatorIds : []).filter((id) => typeof id === "string" && isFacilitator(id)),
      day: Number.isInteger(g.day) && g.day! >= 0 && g.day! <= 6 ? g.day! : null,
      start: Number.isInteger(g.start) && g.start! >= 0 && g.start! < 24 * 60 ? g.start! : null,
      fellowIds: take(g.fellowIds),
      pinnedIds: [],
      locked: g.locked === true,
      earliest: Number.isInteger(g.earliest) && g.earliest! >= 0 && g.earliest! < 24 * 60 ? g.earliest! : null,
      firstMeeting: isDate(g.firstMeeting) ? g.firstMeeting : null,
    });
    const added = groups.at(-1)!;
    added.pinnedIds = (Array.isArray(g.pinnedIds) ? g.pinnedIds : []).filter((id): id is string => added.fellowIds.includes(id as string));
  }
  const removed = (Array.isArray(v.removed) ? v.removed : []).filter((id): id is string => typeof id === "string" && cohortIds.has(id) && !groups.some((g) => g.cohortId === id));
  // Cohorts added in Airtable since the draft was saved.
  for (const g of fallback.groups) {
    if (!groups.some((x) => x.cohortId === g.cohortId) && !removed.includes(g.cohortId)) groups.push({ ...g, fellowIds: take(g.fellowIds) });
  }
  const pool = take(v.pool);
  // Fellows added since: where Airtable has them, or the pool.
  for (const g of fallback.groups) {
    const into = groups.find((x) => x.cohortId === g.cohortId);
    (into ? into.fellowIds : pool).push(...take(g.fellowIds));
  }
  pool.push(...take(fallback.pool));
  const length = SESSION_LENGTHS.includes(v.length as number) ? (v.length as number) : fallback.length;
  const blocked: Plan["blocked"] = {};
  for (const [id, list] of Object.entries(v.blocked && typeof v.blocked === "object" ? v.blocked : {})) {
    if (!isFacilitator(id) || !Array.isArray(list)) continue;
    const ok = list.filter(
      (b): b is [number, number, number] =>
        Array.isArray(b) && b.length === 3 && b.every(Number.isInteger) && b[0] >= 0 && b[0] <= 6 && b[1] >= 0 && b[2] > b[1] && b[2] <= 24 * 60,
    );
    if (ok.length) blocked[id] = ok.slice(0, 100);
  }
  const earliest = Number.isInteger(v.earliest) && v.earliest! >= 0 && v.earliest! < 24 * 60 ? v.earliest! : null;
  return { length, groups: numbered(groups), pool, removed, blocked, earliest, firstWeek: isDate(v.firstWeek) ? v.firstWeek : null };
}

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

type RosterLike = {
  fellows: { id: string; cohortIds: string[] }[];
  cohorts: { id: string; groupName: string; track: string; facilitatorIds: string[]; meeting: { day: string; start: string; end: string; first: string } }[];
};

// The plan as things stand in Airtable, the starting point with no draft.
export function planFromRoster(roster: RosterLike): Plan {
  const lengths = roster.cohorts.map((c) => (toMinutes(c.meeting.end) ?? 0) - (toMinutes(c.meeting.start) ?? 0)).filter((l) => SESSION_LENGTHS.includes(l));
  return {
    length: lengths[0] ?? 120,
    groups: numbered(roster.cohorts.map((c) => {
      const day = DAY_NAMES.indexOf(c.meeting.day);
      return {
        key: c.id,
        cohortId: c.id,
        number: /^\d+$/.test(c.groupName) ? Number(c.groupName) : null,
        track: c.track,
        facilitatorIds: c.facilitatorIds,
        day: day >= 0 ? day : null,
        start: toMinutes(c.meeting.start),
        fellowIds: roster.fellows.filter((f) => f.cohortIds[0] === c.id).map((f) => f.id),
        pinnedIds: [],
        locked: false,
        earliest: null,
        firstMeeting: isDate(c.meeting.first) ? c.meeting.first : null,
      };
    })),
    pool: roster.fellows.filter((f) => !roster.cohorts.some((c) => c.id === f.cohortIds[0])).map((f) => f.id),
    removed: [],
    blocked: {},
    earliest: null,
    firstWeek: null,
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

// The smallest number no other cohort is using.
export const nextNumber = (groups: { number: number | null }[]) => {
  let n = 1;
  while (groups.some((g) => g.number === n)) n++;
  return n;
};

// Gives every cohort without a number the smallest free one.
function numbered(groups: PlanGroup[]) {
  const out: PlanGroup[] = [];
  for (const g of groups) out.push(g.number !== null && !out.some((x) => x.number === g.number) ? g : { ...g, number: null });
  for (const g of out) if (g.number === null) g.number = nextNumber(out);
  return out;
}

// "3 - AISF - Annie & Leo": number, track and facilitators' first names.
export function cohortName(number: number | null, track: string, facilitatorNames: string[]) {
  return [number ?? "", trackShort(track), facilitatorNames.map((n) => n.split(" ")[0]).join(" & ")].filter(Boolean).join(" - ");
}

// Short names for the application tracks, as spelled in Airtable. A track
// not listed here shows in full.
const TRACK_SHORT: Record<string, string> = { "AI Safety Fundamentals": "AISF", "AI Governance and Safety": "AI Governance" };
export const trackShort = (track: string) => TRACK_SHORT[track] ?? track;

// Other words facilitators use for a track in "Preferred track: ..." on
// their Airtable record.
const TRACK_ALIASES: Record<string, string[]> = { "AI Safety Fundamentals": ["Technical"], "AI Governance and Safety": ["Governance"] };

// Whether a facilitator's preferences text names this track as preferred.
export function prefersTrack(preferences: string, track: string) {
  const said = /preferred track:\s*([^|\n]+)/i.exec(preferences)?.[1].trim().toLowerCase();
  if (!said) return false;
  return [track, trackShort(track), ...(TRACK_ALIASES[track] ?? [])].some((name) => name.toLowerCase() === said);
}

// The earliest a cohort may start: its own limit or everyone's, whichever
// is later.
export const earliestFor = (plan: Pick<Plan, "earliest">, g: Pick<PlanGroup, "earliest">) => Math.max(plan.earliest ?? 0, g.earliest ?? 0);

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

// A cohort's first session: its own date if set, otherwise the first of its
// meeting day on or after the plan's start date.
export function firstMeetingFor(plan: Pick<Plan, "firstWeek">, g: Pick<PlanGroup, "firstMeeting" | "day">) {
  if (g.firstMeeting) return g.firstMeeting;
  if (!plan.firstWeek || g.day === null) return null;
  const d = new Date(`${plan.firstWeek}T12:00:00Z`);
  const weekday = (d.getUTCDay() + 6) % 7; // 0 for Monday, like `day`
  d.setUTCDate(d.getUTCDate() + ((g.day - weekday + 7) % 7));
  return d.toISOString().slice(0, 10);
}

// Six weekly sessions: the last is five weeks after the first.
export function lastMeetingFrom(first: string) {
  const d = new Date(`${first}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 35);
  return d.toISOString().slice(0, 10);
}

export const shortDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
