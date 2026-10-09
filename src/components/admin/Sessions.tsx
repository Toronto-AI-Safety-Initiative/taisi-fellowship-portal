"use client";

import FeedbackPeek from "@/components/FeedbackPeek";
import type { Answer } from "@/lib/feedbackQuestions";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Chips from "@/components/Chips";
import Sheet from "@/components/Sheet";
import { MARK } from "@/components/admin/People";
import { send } from "@/lib/client";
import { ATTENDANCE, ATTENDANCE_FIELDS, VISITED, type AttendanceStatus } from "@/lib/schema";

// Each week's session as it will happen: date, time, and any substitute.
export type SessionSlot = { date: string; time: string; sub: string; moved: boolean };
export type SessionCohort = { id: string; label: string; facilitators: string; sessions: Record<number, SessionSlot> };
export type SessionFellow = { id: string; name: string; home: string; attendance: Record<number, AttendanceStatus | "">; feedback?: number[]; answers?: Record<number, Answer[] | null> };
export type SessionVisit = { fellowId: string; cohortId: string; week: number; planned: boolean };

const WEEKS = Object.keys(ATTENDANCE_FIELDS).map(Number);
// What can be marked for a fellow at their own cohort's session. "Attended
// different cohort" comes from moving them instead.
const MARKS = ATTENDANCE.filter((s) => s !== VISITED);
const NOT_MARKED = "Not marked";

// "Sat, Oct 3"
const dayDate = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

// Every cohort's session for a week, and who is at each. Dragging a fellow
// to another cohort in the same week moves them there for that week only;
// dragging them back to their own cohort undoes it. Moving someone into a
// session that already happened records them as having come. Tapping a
// fellow does the same from a list, and marks their attendance.
export default function Sessions({ cohorts, fellows, visits, today }: { cohorts: SessionCohort[]; fellows: SessionFellow[]; visits: SessionVisit[]; today: string }) {
  const router = useRouter();
  // Changes made here, shown straight away until the page reloads its data:
  // "week:fellow" to where they are (and whether they came), and to their mark.
  const [moved, setMoved] = useState<Record<string, { cohort: string; came: boolean }>>({});
  const [marked, setMarked] = useState<Record<string, AttendanceStatus | "">>({});
  const [dragging, setDragging] = useState<{ fellow: string; week: number } | null>(null);
  const [over, setOver] = useState("");
  const [error, setError] = useState("");
  const [picked, setPicked] = useState<{ fellow: SessionFellow; week: number } | null>(null);
  const [shownWeek, setShownWeek] = useState<number | "">("");
  useEffect(() => {
    setMoved({});
    setMarked({});
  }, [visits, fellows]);

  const label = (id: string) => cohorts.find((c) => c.id === id)?.label ?? "another cohort";
  const key = (f: SessionFellow, week: number) => `${week}:${f.id}`;
  const visitOf = (f: SessionFellow, week: number) => {
    const local = moved[key(f, week)];
    if (local) return local.cohort === f.home ? undefined : { cohortId: local.cohort, came: local.came };
    const v = visits.find((x) => x.fellowId === f.id && x.week === week);
    return v ? { cohortId: v.cohortId, came: !v.planned } : undefined;
  };
  const at = (f: SessionFellow, week: number) => visitOf(f, week)?.cohortId ?? f.home;
  const status = (f: SessionFellow, week: number) => marked[key(f, week)] ?? f.attendance[week] ?? "";

  const weeks = WEEKS.map((week) => ({
    week,
    sessions: cohorts
      .flatMap((c) => {
        const slot = c.sessions[week];
        return slot ? [{ ...c, ...slot, past: slot.date < today }] : [];
      })
      .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)),
  })).filter((w) => w.sessions.length);

  async function run(steps: (() => Promise<{ ok: boolean; error?: string }>)[], undo: () => void) {
    setError("");
    for (const step of steps) {
      const result = await step();
      if (!result.ok) {
        undo();
        return setError(result.error ?? "That didn't save.");
      }
    }
    router.refresh();
  }

  function move(f: SessionFellow, week: number, to: string) {
    const from = at(f, week);
    if (from === to) return;
    const k = key(f, week);
    const past = weeks.find((w) => w.week === week)?.sessions.find((s) => s.id === to)?.past ?? false;
    setMoved((m) => ({ ...m, [k]: { cohort: to, came: past } }));
    const body = { cohort: to, week, fellow: f.id };
    void run(
      to === f.home
        ? [() => send("DELETE", "/api/attendance", { cohort: from, week, fellow: f.id })]
        : [() => send("POST", "/api/attendance", { ...body, planned: true }), ...(past ? [() => send("PATCH", "/api/attendance", { ...body, came: true })] : [])],
      () => setMoved((m) => Object.fromEntries(Object.entries(m).filter(([x]) => x !== k))),
    );
  }

  function mark(f: SessionFellow, week: number, value: AttendanceStatus | "") {
    const k = key(f, week);
    setMarked((m) => ({ ...m, [k]: value }));
    void run([() => send("PUT", "/api/attendance", { cohort: f.home, week, fellow: f.id, status: value || null })], () =>
      setMarked((m) => Object.fromEntries(Object.entries(m).filter(([x]) => x !== k))),
    );
  }

  function markVisitor(f: SessionFellow, week: number, came: boolean) {
    const k = key(f, week);
    const host = at(f, week);
    setMoved((m) => ({ ...m, [k]: { cohort: host, came } }));
    void run([() => send("PATCH", "/api/attendance", { cohort: host, week, fellow: f.id, came })], () =>
      setMoved((m) => Object.fromEntries(Object.entries(m).filter(([x]) => x !== k))),
    );
  }

  if (!weeks.length) return <p className="text-[14px] text-muted">No sessions scheduled.</p>;
  // Opens on the first week with a session still to come.
  const current = shownWeek === "" ? (weeks.find((w) => w.sessions.some((s) => !s.past)) ?? weeks.at(-1)!).week : shownWeek;
  const shown = weeks.find((w) => w.week === current)!;

  return (
    <div>
      <p className="text-[14px] text-text-secondary">
        Drag or tap a fellow to move them to another cohort for that week, or to mark their attendance. Move them back to their own cohort to undo.
      </p>
      <div className="mt-4">
        <Chips
          size="sm"
          options={weeks.map((w) => w.week)}
          value={current}
          onChange={setShownWeek}
          format={(w) => {
            const dates = weeks.find((x) => x.week === w)!.sessions.map((s) => s.date);
            return `Week ${w} · ${dayDate(dates[0]).replace(/^\w+, /, "")}`;
          }}
        />
      </div>
      {error && <p className="mt-2 text-[13px] text-danger">{error}</p>}
      <div className="mt-5 grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shown.sessions.map((s) => {
          const week = shown.week;
          const here = fellows.filter((f) => at(f, week) === s.id).sort((a, b) => Number(a.home !== s.id) - Number(b.home !== s.id) || a.name.localeCompare(b.name));
          const away = fellows.filter((f) => f.home === s.id && at(f, week) !== s.id).sort((a, b) => a.name.localeCompare(b.name));
          const moving = dragging?.week === week ? fellows.find((f) => f.id === dragging.fellow) : undefined;
          const open = !!moving && at(moving, week) !== s.id;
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
                if (open && moving) move(moving, week, s.id);
              }}
              className={`card p-3 ${over === target && open ? "outline-2 outline-accent" : ""}`}
            >
              <p className="text-[14px] font-semibold">{s.label}</p>
              <p className="text-[12.5px] text-muted">
                {dayDate(s.date)}
                {s.time && ` · ${s.time}`}
              </p>
              <p className="text-[12.5px] text-muted">
                {s.sub ? (
                  <span className="font-semibold text-accent">Led by {s.sub} (substitute)</span>
                ) : (
                  s.facilitators
                )}
                {s.moved && <span className="font-semibold text-accent"> · moved</span>}
                {(s.sub || s.facilitators) && " · "}
                {s.past ? "Done" : `${here.length} coming`}
              </p>
              <ul className="mt-2 space-y-1">
                {here.map((f) => {
                  const visit = visitOf(f, week);
                  const mine = status(f, week);
                  // A visitor already marked as come stays put until unmarked.
                  const fixed = !!visit?.came;
                  return (
                    <li key={f.id}>
                      <button
                        type="button"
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
                        onClick={() => setPicked({ fellow: f, week })}
                        title={visit ? `From ${label(f.home)}, this week only` : mine || undefined}
                        className={`relative flex w-full items-center justify-between gap-2 rounded-[10px] border px-2.5 py-1.5 text-left text-[14px] lg:py-1 lg:text-[13.5px] ${
                          visit ? "border-dashed border-accent text-accent" : "border-line bg-card"
                        } ${fixed ? "cursor-pointer" : "cursor-grab active:cursor-grabbing"}`}
                      >
                        {f.feedback?.includes(week) && (
                          <FeedbackPeek nested name={f.name} week={week} answers={f.answers?.[week] ?? null} className="absolute -top-1 -left-1 rounded bg-card leading-none" />
                        )}
                        <span className="min-w-0 truncate">{f.name}</span>
                        {visit ? (
                          <span className="shrink-0 text-[11.5px]">{visit.came ? "came" : "visiting"}</span>
                        ) : (
                          mine && (
                            <span className={`inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded text-[10.5px] font-semibold ${MARK[mine].style}`}>
                              {MARK[mine].short}
                            </span>
                          )
                        )}
                      </button>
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

      <Sheet open={!!picked} onClose={() => setPicked(null)} title={picked ? picked.fellow.name : ""} subtitle={picked ? `Week ${picked.week}, from ${label(picked.fellow.home)}` : ""}>
        {picked &&
          (() => {
            const { fellow: f, week } = picked;
            const visit = visitOf(f, week);
            const sessions = weeks.find((w) => w.week === week)?.sessions ?? [];
            return (
              <div className="space-y-6">
                {visit ? (
                  <Chips
                    label={`Attendance at ${label(visit.cohortId)}`}
                    options={["Came", NOT_MARKED]}
                    value={visit.came ? "Came" : NOT_MARKED}
                    onChange={(v) => markVisitor(f, week, v === "Came")}
                  />
                ) : (
                  <Chips
                    label="Attendance"
                    options={[...MARKS, NOT_MARKED]}
                    value={status(f, week) || NOT_MARKED}
                    onChange={(v) => mark(f, week, v === NOT_MARKED ? "" : (v as AttendanceStatus))}
                  />
                )}
                {!visit?.came && (
                  <Chips
                    label="Cohort this week"
                    options={sessions.map((s) => s.id)}
                    value={at(f, week)}
                    onChange={(id) => {
                      setPicked(null);
                      move(f, week, id);
                    }}
                    format={(id) => {
                      const s = sessions.find((x) => x.id === id)!;
                      const note = id === f.home ? ", own cohort" : s.past ? ", already happened" : "";
                      return `${s.label} (${dayDate(s.date)}${s.time ? `, ${s.time}` : ""})${note}`;
                    }}
                  />
                )}
                {visit?.came && <p className="text-[13.5px] text-text-secondary">They came to this session. To move them somewhere else, change Came to Not marked first.</p>}
              </div>
            );
          })()}
      </Sheet>
    </div>
  );
}
