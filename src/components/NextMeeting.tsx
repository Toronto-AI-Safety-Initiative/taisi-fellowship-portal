"use client";

import { useEffect, useState } from "react";
import type { Meeting } from "@/lib/data";
import { WEEKDAYS } from "@/lib/schema";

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
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
// Monday is 0, to match WEEKDAYS.
const weekday = (date: string) => (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;

function clock(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
}

function describe(meeting: Meeting) {
  const day = WEEKDAYS.indexOf(meeting.day);
  const start = toMinutes(meeting.start);
  if (day < 0 || start === null) return null;
  const end = toMinutes(meeting.end) ?? start + 120;
  const now = torontoNow();
  for (let offset = 0; offset < 8; offset++) {
    const date = addDays(now.date, offset);
    if (weekday(date) !== day) continue;
    if (offset === 0 && now.minutes >= end) continue;
    if (meeting.first && date < meeting.first) continue;
    if (meeting.last && date > meeting.last) return null;
    if (offset === 0 && now.minutes >= start) return { live: true, text: `Meeting now, until ${clock(end)}` };
    const when =
      offset === 0
        ? "Today"
        : offset === 1
          ? "Tomorrow"
          : new Date(`${date}T12:00:00Z`).toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
    return { live: false, text: `Next meeting ${when}, ${clock(start)}` };
  }
  // First session is more than a week out.
  if (meeting.first && meeting.first > now.date) {
    const d = new Date(`${meeting.first}T12:00:00Z`).toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
    return { live: false, text: `First meeting ${d}, ${clock(start)}` };
  }
  return null;
}

// The next session, then where: the room or building, and the street
// address, which links to a map. Phones show the place's name without the
// street address, to keep the top bar short. `oneTime` names the cohort a fellow is
// joining for this week only.
export default function NextMeeting({
  meeting,
  location,
  address = "",
  oneTime = "",
}: {
  meeting: Meeting;
  location: string;
  address?: string;
  oneTime?: string;
}) {
  const [info, setInfo] = useState<ReturnType<typeof describe>>(null);
  useEffect(() => {
    const tick = () => setInfo(describe(meeting));
    tick();
    const timer = setInterval(tick, 30_000);
    return () => clearInterval(timer);
  }, [meeting]);
  const place = [location, address].filter(Boolean).join(", ");
  if (!info && !place) return null;
  return (
    <span className="flex items-center gap-2 text-[13px] text-text-secondary">
      {info && <span className={`h-2 w-2 rounded-full ${info.live ? "bg-live shadow-[0_0_0_3px_rgba(46,158,91,0.18)]" : "bg-black/20"}`} aria-hidden />}
      <span>
        {oneTime && (
          <span className="mr-1.5 rounded-full bg-accent/10 px-2 text-[11.5px] leading-[18px] font-semibold text-accent">This week only: {oneTime}</span>
        )}
        {info?.text}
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
