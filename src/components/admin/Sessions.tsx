"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Chips from "@/components/Chips";
import Sheet from "@/components/Sheet";
import { MARK } from "@/components/admin/People";
import { send } from "@/lib/client";
import { sessionDate } from "@/lib/schedule";
import { ATTENDANCE_FIELDS, type AttendanceStatus } from "@/lib/schema";

export type SessionCohort = { id: string; label: string; facilitators: string; time: string; first: string };
export type SessionFellow = { id: string; name: string; home: string; attendance: Record<number, AttendanceStatus | ""> };
export type SessionVisit = { fellowId: string; cohortId: string; week: number; planned: boolean };

const WEEKS = Object.keys(ATTENDANCE_FIELDS).map(Number);

// "Sat, Oct 3"
const dayDate = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

// Who is coming to each upcoming session, week by week. Dragging a fellow to
// another cohort in the same week moves them there for that week only;
// dragging them back to their own cohort undoes it. Tapping a fellow does the
// same from a list, for phones. Small screens show one week at a time.
export default function Sessions({ cohorts, fellows, visits, today }: { cohorts: SessionCohort[]; fellows: SessionFellow[]; visits: SessionVisit[]; today: string }) {
  const router = useRouter();
  // Moves made here, shown straight away: "week:fellow" to the cohort they're in.
  const [moved, setMoved] = useState<Record<string, string>>({});
  const [dragging, setDragging] = useState<{ fellow: string; week: number } | null>(null);
  const [over, setOver] = useState("");
  const [error, setError] = useState("");
  const [picked, setPicked] = useState<{ fellow: SessionFellow; week: number } | null>(null);
  const [shownWeek, setShownWeek] = useState<number | "">("");
  useEffect(() => setMoved({}), [visits]);

  const label = (id: string) => cohorts.find((c) => c.id === id)?.label ?? "another cohort";
  const visitOf = (f: SessionFellow, week: number) => visits.find((v) => v.fellowId === f.id && v.week === week);
  const at = (f: SessionFellow, week: number) => moved[`${week}:${f.id}`] ?? visitOf(f, week)?.cohortId ?? f.home;

  const weeks = WEEKS.map((week) => ({
    week,
    sessions: cohorts
      .flatMap((c) => {
        const date = sessionDate(c.first, week);
        return date ? [{ ...c, date, past: date < today }] : [];
      })
      .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)),
  })).filter((w) => w.sessions.some((s) => !s.past));

  async function move(f: SessionFellow, week: number, to: string) {
    const from = at(f, week);
    if (from === to) return;
    const key = `${week}:${f.id}`;
    setError("");
    setMoved((m) => ({ ...m, [key]: to }));
    const result =
      to === f.home
        ? await send("DELETE", "/api/attendance", { cohort: from, week, fellow: f.id })
        : await send("POST", "/api/attendance", { cohort: to, week, fellow: f.id, planned: true });
    if (!result.ok) {
      setMoved((m) => Object.fromEntries(Object.entries(m).filter(([k]) => k !== key)));
      return setError(result.error);
    }
    router.refresh();
  }

  if (!weeks.length) return <p className="text-[14px] text-muted">No upcoming sessions.</p>;
  const current = shownWeek === "" ? weeks[0].week : shownWeek;
  // Where a fellow can go in a week: any session still to come, or back to
  // their own cohort.
  const choices = (f: SessionFellow, week: number) =>
    (weeks.find((w) => w.week === week)?.sessions ?? []).filter((s) => !s.past || s.id === f.home);

  return (
    <div>
      <p className="text-[14px] text-text-secondary">
        Drag or tap a fellow to move them to another cohort for that week. Move them back to their own cohort to undo.
      </p>
      <div className="mt-4 lg:hidden">
        <Chips size="sm" options={weeks.map((w) => w.week)} value={current} onChange={setShownWeek} format={(w) => `Week ${w}`} />
      </div>
      {error && <p className="mt-2 text-[13px] text-danger">{error}</p>}
      {weeks.map(({ week, sessions }) => (
        <section key={week} className={`mt-6 lg:mt-8 ${week === current ? "" : "hidden lg:block"}`}>
          <p className="hidden text-[16px] font-semibold lg:block">Week {week}</p>
          <div className="grid items-start gap-3 sm:grid-cols-2 lg:mt-2 lg:grid-cols-3 2xl:grid-cols-6">
            {sessions.map((s) => {
              const here = fellows.filter((f) => at(f, week) === s.id).sort((a, b) => Number(a.home !== s.id) - Number(b.home !== s.id) || a.name.localeCompare(b.name));
              const away = fellows.filter((f) => f.home === s.id && at(f, week) !== s.id).sort((a, b) => a.name.localeCompare(b.name));
              const moving = dragging?.week === week ? fellows.find((f) => f.id === dragging.fellow) : undefined;
              // A session that's over only takes back its own fellows.
              const open = !!moving && at(moving, week) !== s.id && (!s.past || moving.home === s.id);
              const target = `${week}:${s.id}`;
              return (
                <div
                  key={s.id}
                  onDragOver={(e) => {
                    if (!open) return;
                    e.preventDefault();
                    setOver(target);
                  }}
                  onDragLeave={() => setOver((o) => (o === target ? "" : o))}
                  onDrop={(e) => {
                    e.preventDefault();
                    setOver("");
                    setDragging(null);
                    if (open && moving) void move(moving, week, s.id);
                  }}
                  className={`card p-3 ${over === target && open ? "outline-2 outline-accent" : ""} ${s.past ? "opacity-70" : ""}`}
                >
                  <p className="text-[14px] font-semibold">{s.label}</p>
                  <p className="text-[12.5px] text-muted">
                    {dayDate(s.date)}
                    {s.time && ` · ${s.time}`}
                  </p>
                  <p className="text-[12.5px] text-muted">
                    {s.facilitators}
                    {s.facilitators && " · "}
                    {s.past ? "Done" : `${here.length} coming`}
                  </p>
                  <ul className="mt-2 space-y-1">
                    {here.map((f) => {
                      const visiting = f.home !== s.id;
                      const visit = visitOf(f, week);
                      // Once the host has marked a visitor present, it's on record.
                      const fixed = visiting && !!visit && !visit.planned && !moved[`${week}:${f.id}`];
                      const status = visiting ? "" : f.attendance[week];
                      return (
                        <li
                          key={f.id}
                          draggable={!fixed}
                          onDragStart={(e) => {
                            e.dataTransfer.setData("text/plain", f.id);
                            e.dataTransfer.effectAllowed = "move";
                            setDragging({ fellow: f.id, week });
                          }}
                          onDragEnd={() => {
                            setDragging(null);
                            setOver("");
                          }}
                          onClick={() => !fixed && setPicked({ fellow: f, week })}
                          title={visiting ? `From ${label(f.home)}, this week only` : status || undefined}
                          className={`flex items-center justify-between gap-2 rounded-[10px] border px-2.5 py-1.5 text-[14px] lg:py-1 lg:text-[13.5px] ${
                            visiting ? "border-dashed border-accent text-accent" : "border-line bg-card"
                          } ${fixed ? "" : "cursor-grab active:cursor-grabbing"}`}
                        >
                          <span className="min-w-0 truncate">{f.name}</span>
                          {visiting ? (
                            <span className="shrink-0 text-[11.5px]">{fixed ? "came" : "visiting"}</span>
                          ) : (
                            s.past &&
                            status && (
                              <span className={`inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded text-[10.5px] font-semibold ${MARK[status].style}`}>
                                {MARK[status].short}
                              </span>
                            )
                          )}
                        </li>
                      );
                    })}
                    {here.length === 0 && <li className="text-[13px] text-muted">No one yet.</li>}
                  </ul>
                  {away.length > 0 && (
                    <ul className="mt-2 space-y-0.5 border-t border-line pt-2 text-[12.5px] text-muted">
                      {away.map((f) => (
                        <li key={f.id} className="truncate">
                          {f.name} → {label(at(f, week))}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}

      <Sheet open={!!picked} onClose={() => setPicked(null)} title={picked ? picked.fellow.name : ""} subtitle={picked ? `Week ${picked.week}, from ${label(picked.fellow.home)}` : ""}>
        {picked && (
          <Chips
            label="Cohort"
            options={choices(picked.fellow, picked.week).map((s) => s.id)}
            value={at(picked.fellow, picked.week)}
            onChange={(id) => {
              setPicked(null);
              void move(picked.fellow, picked.week, id);
            }}
            format={(id) => {
              const s = choices(picked.fellow, picked.week).find((x) => x.id === id)!;
              return `${s.label} (${dayDate(s.date)}${s.time ? `, ${s.time}` : ""})${id === picked.fellow.home ? ", own cohort" : ""}`;
            }}
          />
        )}
      </Sheet>
    </div>
  );
}
