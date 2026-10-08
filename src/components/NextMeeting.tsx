"use client";

import { useEffect, useState } from "react";

// Works in Toronto wall-clock time throughout, since that's where sessions
// happen and what the day and times in Airtable mean.
const TZ = "America/Toronto";

function torontoNow() {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date())
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

const toMinutes = (hhmm: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

function clock(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
}

// The next session from the list (today's if it hasn't ended), as text.
export type UpcomingSession = { date: string; start: string; end: string; sub: string };
function describe(sessions: UpcomingSession[]) {
  const now = torontoNow();
  for (const s of [...sessions].sort((x, y) => x.date.localeCompare(y.date))) {
    const start = toMinutes(s.start);
    if (start === null || s.date < now.date) continue;
    const end = toMinutes(s.end) ?? start + 120;
    if (s.date === now.date && now.minutes >= end) continue;
    if (s.date === now.date && now.minutes >= start) return { live: true, text: `Meeting now, until ${clock(end)}`, sub: s.sub };
    const offset = Math.round((Date.parse(`${s.date}T12:00:00Z`) - Date.parse(`${now.date}T12:00:00Z`)) / 864e5);
    const when =
      offset === 0
        ? "Today"
        : offset === 1
          ? "Tomorrow"
          : new Date(`${s.date}T12:00:00Z`).toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
    return { live: false, text: `Next meeting ${when}, ${clock(start)}`, sub: s.sub };
  }
  return null;
}

// The next session, then where: the room or building, and the street
// address, which links to a map. Phones show the place's name without the
// street address, to keep the top bar short. `oneTime` names the cohort a fellow is
// joining for this week only.
export default function NextMeeting({
  sessions,
  location,
  address = "",
  oneTime = "",
}: {
  sessions: UpcomingSession[];
  location: string;
  address?: string;
  oneTime?: string;
}) {
  const [info, setInfo] = useState<ReturnType<typeof describe>>(null);
  useEffect(() => {
    const tick = () => setInfo(describe(sessions));
    tick();
    const timer = setInterval(tick, 30_000);
    return () => clearInterval(timer);
  }, [sessions]);
  const place = [location, address].filter(Boolean).join(", ");
  if (!info && !place) return null;
  return (
    // A line of its own on phones, so the buttons after it always start on the
    // next line whatever the date's length.
    <span className="flex items-center gap-2 text-[13px] text-text-secondary max-sm:w-full">
      {info && <span className={`h-2 w-2 rounded-full ${info.live ? "bg-live shadow-[0_0_0_3px_rgba(46,158,91,0.18)]" : "bg-black/20"}`} aria-hidden />}
      <span>
        {oneTime && (
          <span className="mr-1.5 rounded-full bg-accent/10 px-2 text-[11.5px] leading-[18px] font-semibold text-accent">This week only: {oneTime}</span>
        )}
        {info?.text}
        {info?.sub && <span className="font-semibold text-accent"> · led by {info.sub}</span>}
        {place && (
          <>
            {info && <span className="text-muted"> · </span>}
            {address ? (
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-muted underline decoration-line underline-offset-2 hover:text-accent"
                title="Open in Google Maps"
              >
                {location || address}
                {location && address && <span className="max-sm:hidden">, {address}</span>}
              </a>
            ) : (
              <span className="text-muted">{place}</span>
            )}
          </>
        )}
      </span>
    </span>
  );
}
