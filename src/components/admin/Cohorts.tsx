"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Cohort } from "@/lib/data";
import Chips from "@/components/Chips";
import Sheet from "@/components/Sheet";
import { send } from "@/lib/client";
import { WEEKDAYS, WEEK_NUMBERS } from "@/lib/schema";

type FellowRow = { id: string; name: string; email: string; timetable: string; cohortId: string };
type Person = { id: string; name: string };

// A tile per cohort with everyone in it, and the details of each cohort
// below. Moving someone asks for confirmation first: it changes which
// cohort's page, doc and attendance list they belong to.
export default function AdminCohorts({ cohorts, facilitators, fellows }: { cohorts: Cohort[]; facilitators: Person[]; fellows: FellowRow[] }) {
  const router = useRouter();
  const [assigned, setAssigned] = useState<Record<string, string>>(() => Object.fromEntries(fellows.map((f) => [f.id, f.cohortId])));
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [moving, setMoving] = useState<FellowRow | null>(null);
  const [newName, setNewName] = useState("");

  const label = (id: string) => (id ? cohorts.find((c) => c.id === id)?.label ?? "Unknown cohort" : "Not in a cohort");
  const q = query.trim().toLowerCase();
  const matches = (f: FellowRow) => !q || f.name.toLowerCase().includes(q) || f.email.toLowerCase().includes(q);
  const groups = [
    ...(fellows.some((f) => !assigned[f.id]) ? [{ id: "", label: "Not in a cohort", facilitators: [] as string[], doc: "" }] : []),
    ...cohorts.map((c) => ({ id: c.id, label: c.label, facilitators: c.facilitatorNames, doc: c.sessionDoc })),
  ].map((g) => ({ ...g, members: fellows.filter((f) => assigned[f.id] === g.id) }));
  const unplaced = groups.find((g) => !g.id)?.members.length ?? 0;

  async function move(fellow: FellowRow, cohortId: string) {
    setError("");
    const result = await send("PATCH", "/api/admin/fellows", { fellow: fellow.id, cohort: cohortId || null });
    if (!result.ok) return setError(`${fellow.name}: ${result.error}`);
    setAssigned((a) => ({ ...a, [fellow.id]: cohortId }));
    setMoving(null);
    router.refresh();
  }

  async function addCohort(e: React.FormEvent) {
    e.preventDefault();
    const result = await send("POST", "/api/admin/cohorts", { name: newName });
    if (!result.ok) return setError(result.error);
    setNewName("");
    router.refresh();
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[22px] font-semibold">Cohorts</h2>
          <p className="mt-1 text-[15px] text-text-secondary">
            {fellows.length} fellows{unplaced ? `, ${unplaced} not in a cohort yet` : ""}.
          </p>
        </div>
        <input type="search" className="field max-w-[280px]" placeholder="Find someone" aria-label="Find a fellow" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {error && (
        <p className="mt-3 text-sm text-danger" role="alert">
          {error}
        </p>
      )}

      <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {groups.map((g) => {
          const shown = g.members.filter(matches);
          return (
            <section key={g.id || "none"} className={`card flex flex-col p-4 ${g.id ? "" : "border-dashed"}`}>
              <div className="flex items-baseline justify-between gap-3 px-1">
                <h3 className="text-[16px] font-semibold">{g.label}</h3>
                <span className="text-[13px] text-muted tabular-nums">{g.members.length}</span>
              </div>
              {g.facilitators.length > 0 && <p className="px-1 text-[12.5px] text-muted">with {g.facilitators.join(" and ")}</p>}
              {g.id && (
                <div className="mt-3 space-y-2 px-1">
                  <a href={`/?cohort=${g.id}`} className="text-[13px] font-semibold text-accent hover:underline">
                    View cohort page
                  </a>
                  <DocLink key={g.doc} cohortId={g.id} cohortName={g.label} doc={g.doc} />
                </div>
              )}
              <ul className="mt-3 flex-1 space-y-0.5">
                {shown.map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-paper">
                    <span className="min-w-0 truncate text-[14px]" title={f.email}>
                      {f.name}
                    </span>
                    <button type="button" className="shrink-0 text-[12.5px] font-semibold text-muted hover:text-accent" onClick={() => setMoving(f)}>
                      Move
                    </button>
                  </li>
                ))}
                {shown.length === 0 && <li className="px-2 py-1.5 text-[13px] text-muted">{q ? "No one matches." : "No one yet."}</li>}
              </ul>
            </section>
          );
        })}
      </div>

      <form onSubmit={addCohort} className="mt-5 flex max-w-[480px] gap-2">
        <input className="field" placeholder="New cohort name" aria-label="New cohort name" value={newName} onChange={(e) => setNewName(e.target.value)} />
        <button type="submit" className="btn btn-secondary shrink-0" disabled={!newName.trim()}>
          Add cohort
        </button>
      </form>

      <h2 className="mt-12 text-[22px] font-semibold">Cohort details</h2>
      <p className="mt-1 mb-4 text-[15px] text-text-secondary">Meeting times here drive the &quot;next meeting&quot; shown at the top of fellows&apos; and facilitators&apos; pages.</p>
      <div className="grid gap-5 lg:grid-cols-2">
        {cohorts.map((c) => (
          <CohortCard key={c.id} cohort={c} facilitators={facilitators} count={fellows.filter((f) => assigned[f.id] === c.id).length} />
        ))}
      </div>

      <Sheet open={!!moving} onClose={() => setMoving(null)} title={moving ? `Move ${moving.name}` : ""} subtitle={moving ? `Currently in ${label(assigned[moving.id])}.` : ""}>
        {moving && (
          <MoveFellow
            key={moving.id}
            fellow={moving}
            current={assigned[moving.id]}
            cohorts={cohorts}
            label={label}
            onMove={(id) => move(moving, id)}
            onCancel={() => setMoving(null)}
          />
        )}
      </Sheet>
    </div>
  );
}

// The cohort's shared doc: open it, or link one. "Create" opens a blank
// Google Doc named after the cohort; paste its link back here.
function DocLink({ cohortId, cohortName, doc }: { cohortId: string; cohortName: string; doc: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(doc);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const result = await send("PATCH", "/api/admin/cohorts", { id: cohortId, sessionDoc: value });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setEditing(false);
    router.refresh();
  }

  if (!editing) {
    return (
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
        {doc ? (
          <a href={doc} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent hover:underline">
            Cohort doc ↗
          </a>
        ) : (
          <span className="text-muted">No cohort doc</span>
        )}
        <button type="button" className="font-semibold text-muted hover:text-accent" onClick={() => setEditing(true)}>
          {doc ? "Change" : "Add doc"}
        </button>
      </p>
    );
  }

  return (
    <form onSubmit={save} className="space-y-2">
      <input
        className="field px-3 py-1.5 text-[13px]"
        type="url"
        placeholder="https://docs.google.com/document/d/…"
        aria-label={`Doc link for ${cohortName}`}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className="btn btn-primary px-3 py-1 text-[12.5px]" disabled={busy}>
          {busy ? "Saving…" : "Save"}
        </button>
        <a
          href={`https://docs.google.com/document/create?title=${encodeURIComponent(`${cohortName} (TAISI)`)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-secondary px-3 py-1 text-[12.5px]"
        >
          Create a new doc ↗
        </a>
        <button type="button" className="text-[12.5px] font-semibold text-muted hover:text-accent" onClick={() => setEditing(false)}>
          Cancel
        </button>
      </div>
      {error && <p className="text-[12.5px] text-danger">{error}</p>}
    </form>
  );
}

// Pick where they go, then confirm.
function MoveFellow({
  fellow,
  current,
  cohorts,
  label,
  onMove,
  onCancel,
}: {
  fellow: FellowRow;
  current: string;
  cohorts: Cohort[];
  label: (id: string) => string;
  onMove: (cohortId: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [target, setTarget] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const options = ["", ...cohorts.map((c) => c.id)].filter((id) => id !== current);

  if (target === null) {
    return (
      <div className="space-y-5">
        {fellow.timetable && (
          <div>
            <p className="text-[13px] font-semibold">Availability</p>
            <pre className="mt-1 rounded-lg bg-paper px-3 py-2 font-sans text-[13px] leading-relaxed whitespace-pre-wrap text-text-secondary">{fellow.timetable}</pre>
          </div>
        )}
        <Chips label="Move to" options={options} value="" onChange={setTarget} format={label} />
      </div>
    );
  }

  return (
    <div>
      <p className="text-[15px] leading-relaxed">
        Move <strong>{fellow.name}</strong> from <strong>{label(current)}</strong> to <strong>{label(target)}</strong>?
      </p>
      <p className="mt-2 text-[14px] text-text-secondary">
        {target
          ? "From their next visit they'll see the new cohort's meeting time and doc, and appear on its facilitator's attendance list. Attendance already taken stays on their record."
          : "They won't see a cohort, meeting time or doc until they're placed again. Attendance already taken stays on their record."}
      </p>
      <div className="mt-5 flex gap-3">
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await onMove(target);
            setBusy(false);
          }}
        >
          {busy ? "Moving…" : "Yes, move them"}
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => setTarget(null)}>
          Back
        </button>
        <button type="button" className="ml-auto text-[13px] font-semibold text-muted hover:text-accent" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function CohortCard({ cohort, facilitators, count }: { cohort: Cohort; facilitators: Person[]; count: number }) {
  const router = useRouter();
  const [f, setF] = useState({
    groupName: cohort.groupName,
    meetingDay: cohort.meeting.day,
    startTime: cohort.meeting.start,
    endTime: cohort.meeting.end,
    firstMeeting: cohort.meeting.first,
    lastMeeting: cohort.meeting.last,
    location: cohort.location,
    format: cohort.format,
    currentWeek: cohort.currentWeek ?? 1,
    sessionDoc: cohort.sessionDoc,
    facilitators: cohort.facilitatorIds,
  });
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setState("idle");
  };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setState("saving");
    setError("");
    const result = await send("PATCH", "/api/admin/cohorts", { id: cohort.id, ...f });
    if (!result.ok) {
      setState("idle");
      return setError(result.error);
    }
    setState("saved");
    router.refresh();
  }

  return (
    <form onSubmit={save} className="card overflow-hidden">
      <div className="flex items-baseline justify-between gap-3 border-b border-line px-4 py-3">
        <h3 className="text-[16px] font-semibold">{cohort.label}</h3>
        <span className="text-[13px] text-muted">{count} fellows</span>
      </div>
      <div className="grid gap-3 p-4 sm:grid-cols-2">
        <Field label="Group name" hint="Added to the end of the cohort's name in Airtable.">
          <input className="field" value={f.groupName} onChange={(e) => set("groupName", e.target.value)} />
        </Field>
        <div className="sm:col-span-2">
          <Chips label="Current week" size="sm" options={WEEK_NUMBERS} value={f.currentWeek} onChange={(v) => set("currentWeek", v)} format={(n) => `Week ${n}`} />
        </div>
        <div className="sm:col-span-2">
          <Chips label="Meets on" size="sm" options={["", ...WEEKDAYS]} value={f.meetingDay} onChange={(v) => set("meetingDay", v)} format={(d) => (d ? d.slice(0, 3) : "Not set")} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From">
            <input className="field" type="time" value={f.startTime} onChange={(e) => set("startTime", e.target.value)} />
          </Field>
          <Field label="To">
            <input className="field" type="time" value={f.endTime} onChange={(e) => set("endTime", e.target.value)} />
          </Field>
        </div>
        <Field label="First session">
          <input className="field" type="date" value={f.firstMeeting} onChange={(e) => set("firstMeeting", e.target.value)} />
        </Field>
        <Field label="Last session">
          <input className="field" type="date" value={f.lastMeeting} onChange={(e) => set("lastMeeting", e.target.value)} />
        </Field>
        <Field label="Location">
          <input className="field" value={f.location} onChange={(e) => set("location", e.target.value)} />
        </Field>
        <Chips label="Format" size="sm" options={["", "In-Person", "Online"]} value={f.format} onChange={(v) => set("format", v)} format={(v) => v || "Not set"} />
        <Field label="Session doc">
          <input className="field" type="url" placeholder="https://docs.google.com/…" value={f.sessionDoc} onChange={(e) => set("sessionDoc", e.target.value)} />
        </Field>
        <fieldset className="sm:col-span-2">
          <legend className="text-[13px] font-semibold">Facilitators</legend>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {facilitators.map((p) => {
              const on = f.facilitators.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set("facilitators", on ? f.facilitators.filter((id) => id !== p.id) : [...f.facilitators, p.id])}
                  className={`border px-2.5 py-1 text-[13px] font-semibold ${on ? "border-accent bg-accent text-white" : "border-line text-text-secondary hover:border-accent"}`}
                >
                  {p.name}
                </button>
              );
            })}
          </div>
        </fieldset>
      </div>
      <div className="flex items-center gap-3 px-4 pb-4">
        <button type="submit" className="btn btn-primary" disabled={state === "saving"}>
          {state === "saving" ? "Saving…" : "Save cohort"}
        </button>
        {state === "saved" && <span className="text-[13px] text-muted">Saved to Airtable</span>}
        {error && <span className="text-[13px] text-danger">{error}</span>}
      </div>
    </form>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-[13px] font-semibold">{label}</span>
      <div className="mt-1">{children}</div>
      {hint && <span className="mt-1 block text-[12px] text-muted">{hint}</span>}
    </label>
  );
}
