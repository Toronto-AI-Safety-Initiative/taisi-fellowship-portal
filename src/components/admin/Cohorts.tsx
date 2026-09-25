"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Cohort } from "@/lib/data";
import Chips from "@/components/Chips";
import { send } from "@/lib/client";
import { WEEKDAYS, WEEK_NUMBERS } from "@/lib/schema";

type Person = { id: string; name: string };

// The cohort's shared doc: open it, or link one. "Create" opens a blank
// Google Doc named after the cohort; paste its link back here.
export function DocLink({ cohortId, cohortName, doc }: { cohortId: string; cohortName: string; doc: string }) {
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


export function CohortCard({ cohort, facilitators, count }: { cohort: Cohort; facilitators: Person[]; count: number }) {
  const router = useRouter();
  const [f, setF] = useState({
    groupName: cohort.groupName,
    meetingDay: cohort.meeting.day,
    startTime: cohort.meeting.start,
    endTime: cohort.meeting.end,
    firstMeeting: cohort.meeting.first,
    lastMeeting: cohort.meeting.last,
    location: cohort.location,
    address: cohort.address,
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
    <form onSubmit={save}>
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
        <Field label="Address">
          <input className="field" value={f.address} onChange={(e) => set("address", e.target.value)} />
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
