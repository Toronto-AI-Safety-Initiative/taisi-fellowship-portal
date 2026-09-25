// Weekly availability as minutes since midnight, per day (0 = Monday).
// Fellows' come from their Timetable text ("Mon: 5 AM–12 PM, 4 PM–12 AM");
// facilitators' from the half-hour slots they ticked for each day
// (" 6:00 PM" meaning 6:00 to 6:30).

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export type Interval = [number, number];
export type Availability = Interval[][]; // seven days of [start, end) intervals

const empty = (): Availability => DAYS.map(() => []);

function merge(list: Interval[]): Interval[] {
  const sorted = [...list].sort((a, b) => a[0] - b[0]);
  const out: Interval[] = [];
  for (const [s, e] of sorted) {
    const last = out.at(-1);
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else out.push([s, e]);
  }
  return out;
}

// "5", "5:30", "12 PM" -> minutes. `meridiem` is used when the text has none.
function clock(text: string, meridiem?: string): { minutes: number; meridiem?: string } | null {
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/i.exec(text.trim());
  if (!m) return null;
  const ap = (m[3] ?? meridiem)?.toUpperCase();
  let h = Number(m[1]) % 12;
  if (ap === "PM") h += 12;
  return { minutes: h * 60 + Number(m[2] ?? 0), meridiem: m[3]?.toUpperCase() };
}

// One line per day, each a comma-separated list of ranges like "9–11 AM",
// "12–1 PM" or "4 PM–12 AM" (an end of 12 AM means midnight).
export function parseTimetable(text: string): Availability {
  const days = empty();
  for (const line of text.split(/\n/)) {
    const m = /^\s*(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\w*\s*:\s*(.*)$/i.exec(line);
    if (!m) continue;
    const day = DAYS.findIndex((d) => d.toLowerCase() === m[1].slice(0, 3).toLowerCase());
    for (const part of m[2].split(",")) {
      const [a, b] = part.split(/\s*[–—-]\s*/);
      if (!a || !b) continue;
      const end = clock(b);
      if (!end) continue;
      let start = clock(a, end.meridiem);
      if (!start) continue;
      let endMin = end.minutes === 0 ? 24 * 60 : end.minutes;
      // "11–1 PM" means 11 AM to 1 PM.
      if (!clock(a)?.meridiem && start.minutes >= endMin && start.minutes >= 12 * 60) start = { minutes: start.minutes - 12 * 60 };
      if (start.minutes < endMin) days[day].push([start.minutes, endMin]);
    }
  }
  return days.map(merge);
}

// Airtable multiple-select slots, one list per day, Monday first.
export function fromSlots(perDay: string[][]): Availability {
  return perDay.map((slots) =>
    merge(
      slots
        .map((s) => clock(s.replace(/\(noon\)/i, "")))
        .filter((c): c is NonNullable<typeof c> => !!c)
        .map((c) => [c.minutes, c.minutes + 30] as Interval),
    ),
  );
}

// Availability with some stretches taken out: [day, start, end] each.
export function subtract(a: Availability, blocked: [number, number, number][]): Availability {
  if (!blocked.length) return a;
  return a.map((intervals, day) =>
    intervals.flatMap(([s, e]) => {
      let pieces: Interval[] = [[s, e]];
      for (const [d, bs, be] of blocked) {
        if (d !== day) continue;
        pieces = pieces.flatMap(([ps, pe]) => (be <= ps || bs >= pe ? [[ps, pe]] : ([[ps, bs], [be, pe]] as Interval[]).filter(([x, y]) => y > x)));
      }
      return pieces;
    }),
  );
}

export const fits = (a: Availability, day: number, start: number, length: number) =>
  a[day]?.some(([s, e]) => s <= start && start + length <= e) ?? false;

// Every half-hour start at which someone is free for the whole session.
export function startTimes(a: Availability, length: number) {
  const out: { day: number; start: number }[] = [];
  a.forEach((intervals, day) => {
    for (const [s, e] of intervals) for (let t = Math.ceil(s / 30) * 30; t + length <= e; t += 30) out.push({ day, start: t });
  });
  return out;
}

export function timeLabel(minutes: number) {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
}

// "Mon 9 am to 1 pm, 3 pm to 6 pm", one entry per day someone is free.
export const describe = (a: Availability) =>
  a.flatMap((intervals, day) => (intervals.length ? [`${DAYS[day]} ${intervals.map(([s, e]) => `${timeLabel(s)} to ${timeLabel(e)}`).join(", ")}`] : []));

export const slotLabel = (day: number, start: number, length: number) => `${DAY_NAMES[day]} ${timeLabel(start)} to ${timeLabel(start + length)}`;
