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

// "Oct 3"
export const shortDate = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-CA", { month: "short", day: "numeric", timeZone: "UTC" });
