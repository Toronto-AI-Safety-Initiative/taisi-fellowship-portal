"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Chips from "@/components/Chips";
import { send } from "@/lib/client";
import type { ScheduleChange } from "@/lib/schedule";

export type ScheduleCohort = {
  id: string;
  label: string;
  facilitators: string;
  sessions: { week: number; date: string; start: string; end: string; sub: string; moved: boolean; usualDate: string }[];
};
type Person = { id: string; name: string };

// "Sat, Oct 10"
const day = (date: string) => (date ? new Date(`${date}T12:00:00Z`).toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }) : "");

// The admin's schedule controls on the Sessions tab: facilitators who can't
// make a session (waiting for a decision), dates with no sessions, and
// changes to one session (a substitute, a new date or time, or no session
// that week, which pushes the rest of that cohort's sessions back a week).
export default function ScheduleAdmin({ cohorts, facilitators, changes, today }: { cohorts: ScheduleCohort[]; facilitators: Person[]; changes: ScheduleChange[]; today: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  // The form for a new date range opens from the + beside the heading.
  const [adding, setAdding] = useState(false);
  const label = (id: string) => cohorts.find((c) => c.id === id)?.label ?? "a cohort";
  const facName = (id: string) => facilitators.find((f) => f.id === id)?.name ?? "";

  async function call(key: string, method: string, body: Record<string, unknown>) {
    setBusy(key);
    setError("");
    const result = await send(method, "/api/schedule", body);
    setBusy("");
    if (!result.ok) {
      setError(result.error);
      return false;
    }
    router.refresh();
    return true;
  }

  const pending = changes.filter((c) => c.kind === "Can't facilitate" && c.status === "Pending");
  const upcomingBlocks = changes.filter((c) => c.kind === "No sessions" && (c.to || c.from) >= today).sort((a, b) => a.from.localeCompare(b.from));
  // A push back is a no-session day for one cohort ("Push back a week"); it's
  // listed with the other one-session changes, where it can be undone.
  const isPush = (c: ScheduleChange) => c.cohortIds.length === 1 && (!c.to || c.to === c.from);
  const blocks = upcomingBlocks.filter((c) => !isPush(c));
  const pushes = upcomingBlocks.filter(isPush);
  const single = changes.filter((c) => (c.kind === "Moved" || c.kind === "Substitute") && c.status === "Approved");

  return (
    <section className="mb-8 space-y-6">
      <h2 className="text-[16px] font-semibold">Schedule</h2>
      {error && <p className="text-[13px] text-danger">{error}</p>}

      {pending.length > 0 && (
        <div>
          <h3 className="mb-2 text-[14px] font-semibold">Facilitators who can&apos;t make a session</h3>
          <p className="mb-2 text-[13px] text-text-secondary">Fellows aren&apos;t told until you put in a substitute or move the session.</p>
          <ul className="space-y-2">
            {pending.map((r) => {
              const c = cohorts.find((x) => x.id === r.cohortIds[0]);
              const s = c?.sessions.find((x) => x.week === r.week);
              return (
                <li key={r.id} className="card px-4 py-3">
                  <p className="text-[14px]">
                    <span className="font-semibold">{facName(r.facilitatorIds[0]) || r.createdBy}</span> can&apos;t make {label(r.cohortIds[0])}, week {r.week}
                    {s && <span className="text-muted"> · {day(s.date)}</span>}
                  </p>
                  {r.note && <p className="mt-0.5 text-[13px] text-text-secondary">&ldquo;{r.note}&rdquo;</p>}
                  {(r.subId || r.subName) && <p className="mt-0.5 text-[13px] text-text-secondary">Suggested substitute: {r.subName || facName(r.subId)}</p>}
                  <Resolve
                    facilitators={facilitators.filter((f) => !r.facilitatorIds.includes(f.id))}
                    suggested={{ subId: r.subId, subName: r.subName }}
                    session={s}
                    busy={busy === r.id}
                    onSub={(sub) => call(r.id, "PATCH", { id: r.id, decision: "substitute", ...sub })}
                    onMove={(m) => call(r.id, "PATCH", { id: r.id, decision: "move", ...m })}
                    onDecline={() => call(r.id, "PATCH", { id: r.id, decision: "decline" })}
                  />
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div>
        <div className="mb-2 flex items-center gap-2">
          <h3 className="text-[14px] font-semibold">Dates with no sessions</h3>
          <button
            type="button"
            onClick={() => setAdding((a) => !a)}
            aria-expanded={adding}
            aria-label={adding ? "Hide the form for a new date range" : "Add a date range with no sessions"}
            title={adding ? "Hide" : "Add dates"}
            className="flex h-6 w-6 items-center justify-center rounded-md border border-line text-[16px] leading-none font-semibold text-text-secondary hover:border-accent hover:text-accent"
          >
            {adding ? "−" : "+"}
          </button>
        </div>
        {blocks.length > 0 && (
          <ul className="card mb-3 px-4">
            {blocks.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3 border-b border-line py-2.5 text-[14px] last:border-b-0">
                <span>
                  <span className="font-semibold">
                    {day(b.from)}
                    {b.to && b.to !== b.from && ` to ${day(b.to)}`}
                  </span>
                  <span className="text-text-secondary"> · {b.cohortIds.length ? b.cohortIds.map(label).join(", ") : "All cohorts"}</span>
                  {b.note && <span className="text-muted"> · {b.note}</span>}
                </span>
                <button type="button" className="text-[13px] font-semibold text-muted hover:text-danger" disabled={!!busy} onClick={() => call(b.id, "DELETE", { id: b.id })}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        {adding && (
          <BlockForm
            cohorts={cohorts}
            busy={busy === "block"}
            onAdd={async (b) => {
              const ok = await call("block", "POST", { kind: "No sessions", ...b });
              if (ok) setAdding(false);
              return ok;
            }}
          />
        )}
      </div>

      <div>
        <h3 className="mb-2 text-[14px] font-semibold">Change one session</h3>
        <SessionForm
          cohorts={cohorts}
          facilitators={facilitators}
          today={today}
          busy={busy === "session"}
          onChange={(body) => call("session", "POST", body)}
        />
        {single.length + pushes.length > 0 && (
          <ul className="card mt-3 px-4">
            {pushes.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 border-b border-line py-2.5 text-[14px] last:border-b-0">
                <span>
                  <span className="font-semibold">{label(p.cohortIds[0])}</span>
                  <span className="text-text-secondary"> · no session on {day(p.from)}, later sessions pushed back a week</span>
                </span>
                <button type="button" className="shrink-0 text-[13px] font-semibold text-muted hover:text-danger" disabled={!!busy} onClick={() => call(p.id, "DELETE", { id: p.id })}>
                  {busy === p.id ? "Undoing…" : "Undo push back"}
                </button>
              </li>
            ))}
            {single.map((c) => {
              const s = cohorts.find((x) => x.id === c.cohortIds[0])?.sessions.find((x) => x.week === c.week);
              return (
                <li key={c.id} className="flex items-center justify-between gap-3 border-b border-line py-2.5 text-[14px] last:border-b-0">
                  <span>
                    <span className="font-semibold">
                      {label(c.cohortIds[0])}, week {c.week}
                    </span>
                    <span className="text-text-secondary">
                      {" · "}
                      {c.kind === "Moved" ? `moved to ${day(c.newDate)}${c.start ? `, ${c.start}${c.end ? ` to ${c.end}` : ""}` : ""}` : `led by ${c.subName || facName(c.subId)}`}
                    </span>
                    {c.kind === "Moved" && s && s.usualDate !== c.newDate && <span className="text-muted"> (was {day(s.usualDate)})</span>}
                  </span>
                  <button type="button" className="text-[13px] font-semibold text-muted hover:text-danger" disabled={!!busy} onClick={() => call(c.id, "DELETE", { id: c.id })}>
                    Remove
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

// A substitute: one of the facilitators, or a name typed in.
function SubPicker({ facilitators, value, onChange }: { facilitators: Person[]; value: { subId: string; subName: string }; onChange: (v: { subId: string; subName: string }) => void }) {
  return (
    <div className="space-y-2">
      <Chips
        size="sm"
        options={facilitators.map((f) => f.id)}
        value={value.subId}
        onChange={(id) => onChange({ subId: id, subName: "" })}
        format={(id) => facilitators.find((f) => f.id === id)?.name ?? ""}
      />
      <input
        className="field max-w-[320px] px-3 py-1.5 text-[13.5px]"
        placeholder="Or type someone else's name"
        aria-label="Substitute's name"
        value={value.subName}
        onChange={(e) => onChange({ subId: "", subName: e.target.value })}
      />
    </div>
  );
}

function MoveFields({ value, onChange }: { value: { newDate: string; start: string; end: string }; onChange: (v: { newDate: string; start: string; end: string }) => void }) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="text-[12.5px] font-semibold">
        New date
        <input type="date" className="field mt-1 px-2 py-1.5 text-[13.5px]" value={value.newDate} onChange={(e) => onChange({ ...value, newDate: e.target.value })} />
      </label>
      <label className="text-[12.5px] font-semibold">
        Starts
        <input type="time" className="field mt-1 px-2 py-1.5 text-[13.5px]" value={value.start} onChange={(e) => onChange({ ...value, start: e.target.value })} />
      </label>
      <label className="text-[12.5px] font-semibold">
        Ends
        <input type="time" className="field mt-1 px-2 py-1.5 text-[13.5px]" value={value.end} onChange={(e) => onChange({ ...value, end: e.target.value })} />
      </label>
    </div>
  );
}

// Settling a facilitator's request.
function Resolve({
  facilitators,
  suggested,
  session,
  busy,
  onSub,
  onMove,
  onDecline,
}: {
  facilitators: Person[];
  suggested: { subId: string; subName: string };
  session?: { date: string; start: string; end: string };
  busy: boolean;
  onSub: (v: { subId: string; subName: string }) => void;
  onMove: (v: { newDate: string; start: string; end: string }) => void;
  onDecline: () => void;
}) {
  const [mode, setMode] = useState<"sub" | "move" | "">("");
  const [sub, setSub] = useState(suggested);
  const [move, setMove] = useState({ newDate: session?.date ?? "", start: session?.start ?? "", end: session?.end ?? "" });
  return (
    <div className="mt-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={`btn px-3 py-1.5 text-[13px] ${mode === "sub" ? "btn-primary" : "btn-secondary"}`} onClick={() => setMode("sub")}>
          Put in a substitute
        </button>
        <button type="button" className={`btn px-3 py-1.5 text-[13px] ${mode === "move" ? "btn-primary" : "btn-secondary"}`} onClick={() => setMode("move")}>
          Move the session
        </button>
        <button type="button" className="px-2 text-[13px] font-semibold text-muted hover:text-danger" disabled={busy} onClick={onDecline}>
          Decline
        </button>
      </div>
      {mode === "sub" && (
        <div className="mt-3 space-y-2">
          <SubPicker facilitators={facilitators} value={sub} onChange={setSub} />
          <button type="button" className="btn btn-primary px-3 py-1.5 text-[13px]" disabled={busy || (!sub.subId && !sub.subName.trim())} onClick={() => onSub(sub)}>
            {busy ? "Saving…" : "Confirm substitute"}
          </button>
        </div>
      )}
      {mode === "move" && (
        <div className="mt-3 space-y-2">
          <MoveFields value={move} onChange={setMove} />
          <button type="button" className="btn btn-primary px-3 py-1.5 text-[13px]" disabled={busy || !move.newDate} onClick={() => onMove(move)}>
            {busy ? "Saving…" : "Move it"}
          </button>
        </div>
      )}
    </div>
  );
}

function BlockForm({ cohorts, busy, onAdd }: { cohorts: ScheduleCohort[]; busy: boolean; onAdd: (b: Record<string, unknown>) => Promise<boolean> }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [which, setWhich] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const toggle = (id: string) => setWhich((w) => (w.includes(id) ? w.filter((x) => x !== id) : [...w, id]));
  return (
    <div className="card space-y-3 px-4 py-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-[12.5px] font-semibold">
          From
          <input type="date" className="field mt-1 px-2 py-1.5 text-[13.5px]" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="text-[12.5px] font-semibold">
          To
          <input type="date" className="field mt-1 px-2 py-1.5 text-[13.5px]" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </label>
        <label className="min-w-[200px] flex-1 text-[12.5px] font-semibold">
          Why
          <input className="field mt-1 px-3 py-1.5 text-[13.5px]" placeholder="Reading week, Thanksgiving…" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          aria-pressed={!which.length}
          onClick={() => setWhich([])}
          className={`border px-2.5 py-1 text-[12.5px] font-semibold ${!which.length ? "border-accent bg-accent text-white" : "border-line text-text-secondary hover:border-accent"}`}
        >
          All cohorts
        </button>
        {cohorts.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={which.includes(c.id)}
            onClick={() => toggle(c.id)}
            className={`border px-2.5 py-1 text-[12.5px] font-semibold ${which.includes(c.id) ? "border-accent bg-accent text-white" : "border-line text-text-secondary hover:border-accent"}`}
          >
            {c.label}
          </button>
        ))}
      </div>
      <p className="text-[12.5px] text-muted">Any session on these dates moves to the next free week, and that cohort&apos;s later sessions move back a week too.</p>
      <button
        type="button"
        className="btn btn-primary px-3 py-1.5 text-[13px]"
        disabled={busy || !from}
        onClick={async () => {
          if (await onAdd({ from, to: to || from, cohorts: which, note })) {
            setFrom("");
            setTo("");
            setWhich([]);
            setNote("");
          }
        }}
      >
        {busy ? "Adding…" : "Add dates with no sessions"}
      </button>
    </div>
  );
}

// Changing one cohort's session for one week.
function SessionForm({
  cohorts,
  facilitators,
  today,
  busy,
  onChange,
}: {
  cohorts: ScheduleCohort[];
  facilitators: Person[];
  today: string;
  busy: boolean;
  onChange: (body: Record<string, unknown>) => Promise<boolean>;
}) {
  const [cohort, setCohort] = useState("");
  const [week, setWeek] = useState<number | "">("");
  const [mode, setMode] = useState<"sub" | "move" | "skip" | "">("");
  const [sub, setSub] = useState({ subId: "", subName: "" });
  const [move, setMove] = useState({ newDate: "", start: "", end: "" });
  const c = cohorts.find((x) => x.id === cohort);
  const upcoming = (c?.sessions ?? []).filter((s) => s.date >= today);
  const s = upcoming.find((x) => x.week === week);
  const reset = () => {
    setMode("");
    setSub({ subId: "", subName: "" });
  };
  return (
    <div className="card space-y-3 px-4 py-3">
      <Chips size="sm" label="Cohort" options={cohorts.map((x) => x.id)} value={cohort} onChange={(id) => (setCohort(id), setWeek(""), reset())} format={(id) => cohorts.find((x) => x.id === id)?.label ?? ""} />
      {c && (
        <Chips
          size="sm"
          label="Session"
          options={upcoming.map((x) => x.week)}
          value={week}
          onChange={(w) => {
            setWeek(w);
            reset();
            const t = upcoming.find((x) => x.week === w);
            setMove({ newDate: t?.date ?? "", start: t?.start ?? "", end: t?.end ?? "" });
          }}
          format={(w) => `Week ${w} · ${day(upcoming.find((x) => x.week === w)?.date ?? "")}`}
        />
      )}
      {s && (
        <>
          <p className="text-[13px] text-text-secondary">
            {day(s.date)}, {s.start} to {s.end} · led by {s.sub || c?.facilitators || "their facilitator"}
            {s.moved && " · already moved"}
          </p>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["skip", "Push back a week"],
                ["sub", "Substitute facilitator"],
                ["move", "New date or time"],
              ] as const
            ).map(([m, text]) => (
              <button key={m} type="button" className={`btn px-3 py-1.5 text-[13px] ${mode === m ? "btn-primary" : "btn-secondary"}`} onClick={() => setMode(m)}>
                {text}
              </button>
            ))}
          </div>
          {mode === "sub" && (
            <div className="space-y-2">
              <SubPicker facilitators={facilitators} value={sub} onChange={setSub} />
              <button
                type="button"
                className="btn btn-primary px-3 py-1.5 text-[13px]"
                disabled={busy || (!sub.subId && !sub.subName.trim())}
                onClick={async () => (await onChange({ kind: "Substitute", cohort, week, ...sub })) && reset()}
              >
                {busy ? "Saving…" : "Save substitute"}
              </button>
            </div>
          )}
          {mode === "move" && (
            <div className="space-y-2">
              <MoveFields value={move} onChange={setMove} />
              <button
                type="button"
                className="btn btn-primary px-3 py-1.5 text-[13px]"
                disabled={busy || !move.newDate}
                onClick={async () => (await onChange({ kind: "Moved", cohort, week, ...move })) && reset()}
              >
                {busy ? "Saving…" : "Move this session"}
              </button>
            </div>
          )}
          {mode === "skip" && (
            <div className="space-y-2">
              <p className="text-[13px] text-text-secondary">
                {c?.label} won&apos;t meet on {day(s.date)}. This session and all their later ones move back a week (past any dates with no sessions).
              </p>
              <button
                type="button"
                className="btn btn-primary px-3 py-1.5 text-[13px]"
                disabled={busy}
                onClick={async () => (await onChange({ kind: "No sessions", from: s.date, to: s.date, cohorts: [cohort], note: "" })) && reset()}
              >
                {busy ? "Saving…" : "Push back"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
