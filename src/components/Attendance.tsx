"use client";

import FeedbackPeek from "./FeedbackPeek";
import type { Answer } from "@/lib/feedbackQuestions";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LeftBadge } from "@/components/CohortPeople";
import { send } from "@/lib/client";
import type { AttendanceStatus } from "@/lib/schema";

// `away` names the cohort a fellow was moved to for this week. `left` is
// "Dropped out", "Declined" or "Deferred to winter": they're listed, greyed,
// with nothing to mark.
// `note` is what they told the portal about this week, like "can't make it".
type Member = { id: string; name: string; status: AttendanceStatus | ""; away?: string; left?: string; note?: string; feedback?: boolean; answers?: Answer[] | null };
// `planned` is a visitor the host hasn't marked present yet.
type Other = { id: string; name: string; home: string; planned?: boolean };

// The Airtable choices, with shorter labels for the buttons.
const OPTIONS: { value: AttendanceStatus; label: string; on: string }[] = [
  { value: "Fully present", label: "Present", on: "border-accent bg-accent text-white" },
  { value: "Left early", label: "Left early", on: "border-amber-deep bg-amber-mist text-plum-deep" },
  { value: "Absent with warning", label: "Absent, told us", on: "border-text-secondary bg-black/[0.07] text-text" },
  { value: "Absent without warning", label: "Absent, no word", on: "border-danger bg-danger text-white" },
];

// Each tap saves straight to the fellow's "Week N attendance" column.
export default function Attendance({
  cohortId,
  week,
  members,
  visitors,
  candidates,
}: {
  cohortId: string;
  week: number;
  members: Member[];
  visitors: Other[];
  candidates: Other[];
}) {
  const router = useRouter();
  const [status, setStatus] = useState<Record<string, AttendanceStatus | "">>(() => Object.fromEntries(members.map((m) => [m.id, m.status])));
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");
  const [guests, setGuests] = useState(visitors);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState("");

  async function mark(id: string, value: AttendanceStatus) {
    const previous = status[id];
    const next = previous === value ? null : value;
    setStatus((s) => ({ ...s, [id]: next ?? "" }));
    setPending((p) => ({ ...p, [id]: true }));
    setError("");
    const result = await send("PUT", "/api/attendance", { cohort: cohortId, week, fellow: id, status: next });
    setPending((p) => ({ ...p, [id]: false }));
    if (!result.ok) {
      setStatus((s) => ({ ...s, [id]: previous }));
      setError(result.error);
    }
  }

  async function addGuest(person: Other) {
    setBusy(person.id);
    setError("");
    const result = await send("POST", "/api/attendance", { cohort: cohortId, week, fellow: person.id });
    setBusy("");
    if (!result.ok) return setError(result.error);
    setGuests((g) => [...g, { ...person, planned: true }]);
    setQuery("");
    router.refresh();
  }

  async function toggleCame(person: Other) {
    setError("");
    setBusy(person.id);
    const result = await send("PATCH", "/api/attendance", { cohort: cohortId, week, fellow: person.id, came: !!person.planned });
    setBusy("");
    if (!result.ok) return setError(result.error);
    setGuests((g) => g.map((x) => (x.id === person.id ? { ...x, planned: !x.planned } : x)));
    router.refresh();
  }

  async function removeGuest(person: Other) {
    setError("");
    const result = await send("DELETE", "/api/attendance", { cohort: cohortId, week, fellow: person.id });
    if (!result.ok) return setError(result.error);
    setGuests((g) => g.filter((x) => x.id !== person.id));
    router.refresh();
  }

  const active = members.filter((m) => !m.left);
  const counts = OPTIONS.map((o) => ({ ...o, n: active.filter((m) => status[m.id] === o.value).length })).filter((o) => o.n);
  const unmarked = active.filter((m) => !status[m.id]).length;
  const q = query.trim().toLowerCase();
  const matches = q ? candidates.filter((c) => !guests.some((g) => g.id === c.id) && c.name.toLowerCase().includes(q)).slice(0, 6) : [];

  return (
    <div>
      <p className="text-[14px] text-text-secondary">
        {counts.map((c) => `${c.n} ${c.label.toLowerCase()}`).join(" · ")}
        {counts.length > 0 && unmarked > 0 && " · "}
        {unmarked > 0 && `${unmarked} not marked`}
        {guests.length > 0 && ` · ${guests.length} visiting`}
      </p>
      {error && (
        <p className="mt-3 text-sm text-danger" role="alert">
          {error}
        </p>
      )}

      <ul className="card mt-3 px-4">
        {members.map((m) => m.left ? (
          <li key={m.id} className="flex flex-wrap items-center gap-2 border-b border-line py-3 opacity-60 last:border-b-0">
            <span className="text-[15px] font-semibold">{m.name}</span>
            <LeftBadge status={m.left} />
          </li>
        ) : (
          <li key={m.id} className="flex flex-col gap-2 border-b border-line py-3 last:border-b-0 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-[15px] font-semibold">
              {m.name}
              {m.feedback && <FeedbackPeek name={m.name} week={week} answers={m.answers ?? null} className="ml-1.5 inline-block align-[1px]" />}
              {(m.away || status[m.id] === "Attended different cohort") && (
                <span className="ml-2 text-[13px] font-normal text-muted">at {m.away || "another cohort"} this week</span>
              )}
              {m.note && !m.away && <span className="block text-[13px] font-normal text-text-secondary">Told us: {m.note}</span>}
            </span>
            <div className={`flex flex-wrap gap-1.5 ${pending[m.id] ? "opacity-60" : ""}`} role="group" aria-label={`Attendance for ${m.name}`}>
              {OPTIONS.map((o) => {
                const on = status[m.id] === o.value;
                return (
                  <button
                    key={o.value}
                    type="button"
                    aria-pressed={on}
                    onClick={() => mark(m.id, o.value)}
                    className={`border px-2.5 py-1.5 text-[13px] font-semibold transition-colors ${on ? o.on : "border-line text-text-secondary hover:border-accent hover:text-accent"}`}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
        {members.length === 0 && <li className="py-4 text-[14px] text-muted">No fellows are assigned to this cohort in Airtable yet.</li>}
      </ul>

      <div className="mt-8">
        <h3 className="text-[15px] font-semibold">Visiting this week</h3>
        <p className="mt-1 text-[14px] text-text-secondary">
          Fellows from another cohort at your session this week. Once marked present, their own record shows they attended a different cohort.
        </p>
        {guests.length > 0 && (
          <ul className="card mt-3 px-4">
            {guests.map((g) => (
              <li key={g.id} className="flex items-center justify-between gap-3 border-b border-line py-2.5 last:border-b-0">
                <span className="text-[15px]">
                  <span className="font-semibold">{g.name}</span>
                  {g.home && <span className="ml-2 text-[13px] text-muted">from {g.home}</span>}
                </span>
                <span className="flex shrink-0 items-center gap-3">
                  <button
                    type="button"
                    aria-pressed={!g.planned}
                    disabled={busy === g.id}
                    onClick={() => toggleCame(g)}
                    className={`border px-2.5 py-1.5 text-[13px] font-semibold transition-colors ${!g.planned ? "border-accent bg-accent text-white" : "border-line text-text-secondary hover:border-accent hover:text-accent"}`}
                  >
                    Present
                  </button>
                  <button type="button" className="text-[13px] font-semibold text-accent hover:underline" onClick={() => removeGuest(g)}>
                    Remove
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 max-w-[520px]">
          <input
            type="search"
            className="field"
            placeholder="Search a fellow's name to add them"
            aria-label="Search fellows to add"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {matches.length > 0 && (
            <ul className="card mt-2 p-1.5">
              {matches.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() => addGuest(c)}
                    className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-paper"
                  >
                    <span className="text-[14.5px]">
                      <span className="font-semibold">{c.name}</span>
                      {c.home && <span className="ml-2 text-[13px] text-muted">{c.home}</span>}
                    </span>
                    <span className="text-[13px] font-semibold text-accent">{busy === c.id ? "Adding…" : "Add"}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {q && matches.length === 0 && <p className="mt-2 text-[13px] text-muted">No other fellows match.</p>}
        </div>
      </div>
    </div>
  );
}
