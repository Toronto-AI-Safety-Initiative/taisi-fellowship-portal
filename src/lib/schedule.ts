// Dates and the schedule, in Toronto dates. A cohort's sessions are worked
// out once, in getRoster, by buildSessions below; everything else reads them
// (dateOf, opensOnFor, currentWeekOf, latestWeekOf). A week opens for fellows
// on the day of the session before it; weeks 0 and 1 are always open.

const TZ = "America/Toronto";

// Today in Toronto as "YYYY-MM-DD".
export const torontoToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

// "Oct 3"
export const shortDate = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-CA", { month: "short", day: "numeric", timeZone: "UTC" });

// One cohort's session for one week, as it will actually happen: after any
// weeks with no sessions, any move, and any substitute facilitator.
export type Session = {
  week: number;
  date: string;
  start: string;
  end: string;
  // Moved to this date or time from where it would have been.
  moved: boolean;
  usualDate: string;
  // Who leads it instead of the cohort's facilitator, if anyone.
  sub: string;
  subId: string;
};
export type ScheduleChange = {
  id: string;
  kind: "No sessions" | "Moved" | "Substitute" | "Can't facilitate";
  cohortIds: string[];
  from: string;
  to: string;
  week: number;
  newDate: string;
  start: string;
  end: string;
  facilitatorIds: string[];
  subId: string;
  subName: string;
  status: "Pending" | "Approved" | "Declined";
  note: string;
  createdBy: string;
  created: string;
};

const SESSIONS = 6;
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

// A cohort's sessions, weekly from its first meeting, skipping any week whose
// date has no sessions (pushing the rest back a week each time), then with
// moves and substitutes applied.
export function buildSessions(
  cohortId: string,
  meeting: { first: string; start: string; end: string },
  changes: ScheduleChange[],
  facilitatorName: (id: string) => string,
): Session[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(meeting.first)) return [];
  const mine = (c: ScheduleChange) => c.status === "Approved" && (c.cohortIds.length === 0 || c.cohortIds.includes(cohortId));
  const blocks = changes.filter((c) => c.kind === "No sessions" && mine(c) && c.from);
  const blocked = (d: string) => blocks.some((b) => b.from <= d && d <= (b.to || b.from));
  const out: Session[] = [];
  for (let k = 0; out.length < SESSIONS && k < 60; k++) {
    const d = addDays(meeting.first, 7 * k);
    if (blocked(d)) continue;
    out.push({ week: out.length + 1, date: d, start: meeting.start, end: meeting.end, moved: false, usualDate: d, sub: "", subId: "" });
  }
  for (const s of out) {
    const at = (kind: ScheduleChange["kind"]) => changes.filter((c) => c.kind === kind && c.week === s.week && c.status === "Approved" && c.cohortIds.includes(cohortId)).at(-1);
    const move = at("Moved");
    if (move) Object.assign(s, { date: move.newDate || s.date, start: move.start || s.start, end: move.end || s.end, moved: true });
    const sub = at("Substitute");
    if (sub) Object.assign(s, { sub: sub.subName || facilitatorName(sub.subId), subId: sub.subId });
  }
  return out;
}

type Scheduled = { sessions: Session[] };
// The date of a cohort's session for a week, or null.
export const dateOf = (c: Scheduled, week: number) => c.sessions.find((s) => s.week === week)?.date ?? null;
export const sessionOf = (c: Scheduled, week: number) => c.sessions.find((s) => s.week === week);
// When a week opens for fellows: the day of the session before it.
export const opensOnFor = (c: Scheduled, week: number) => (week <= 1 ? null : dateOf(c, week - 1));
// The week of today's session or the next one; the last week once all are done.
export function currentWeekOf(c: Scheduled, today: string): number | null {
  if (!c.sessions.length) return null;
  return c.sessions.find((s) => s.date >= today)?.week ?? c.sessions.at(-1)!.week;
}
// The week of the most recent session (today's included), or week 1 before
// the first.
export function latestWeekOf(c: Scheduled, today: string): number | null {
  if (!c.sessions.length) return null;
  return [...c.sessions].reverse().find((s) => s.date <= today)?.week ?? 1;
}
