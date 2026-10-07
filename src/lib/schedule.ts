// When each week opens for a cohort's fellows: on the day of the session
// before it, so week 2 opens the day of the week 1 session. Weeks 0 and 1 are
// always open. Sessions are counted weekly from the cohort's first meeting,
// in Toronto dates.

const TZ = "America/Toronto";

// Today in Toronto as "YYYY-MM-DD".
export const torontoToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

// The date a week opens, or null if it's always open (or the cohort has no
// first meeting set).
export function opensOn(firstMeeting: string, week: number): string | null {
  if (week <= 1 || !/^\d{4}-\d{2}-\d{2}$/.test(firstMeeting)) return null;
  return new Date(Date.parse(`${firstMeeting}T12:00:00Z`) + 7 * (week - 2) * 864e5).toISOString().slice(0, 10);
}

// The date of a cohort's session for a week, counted weekly from its first
// meeting. Null without a first meeting.
export function sessionDate(firstMeeting: string, week: number): string | null {
  if (week < 1 || !/^\d{4}-\d{2}-\d{2}$/.test(firstMeeting)) return null;
  return new Date(Date.parse(`${firstMeeting}T12:00:00Z`) + 7 * (week - 1) * 864e5).toISOString().slice(0, 10);
}

// A cohort's current week: the week of its session today, or of its next one.
// Before the first session it's week 1; after the last, week 6.
export function currentSessionWeek(firstMeeting: string, today: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(firstMeeting)) return null;
  for (let w = 1; w <= 6; w++) if ((sessionDate(firstMeeting, w) ?? "") >= today) return w;
  return 6;
}

// "Oct 3"
export const shortDate = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-CA", { month: "short", day: "numeric", timeZone: "UTC" });

// The week of a cohort's most recent session (or week 1 before the first),
// for defaulting the session feedback form. Null without a first meeting.
export function sessionWeek(firstMeeting: string, today: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(firstMeeting)) return null;
  if (today < firstMeeting) return 1;
  const days = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${firstMeeting}T12:00:00Z`)) / 864e5);
  return Math.min(6, Math.floor(days / 7) + 1);
}
