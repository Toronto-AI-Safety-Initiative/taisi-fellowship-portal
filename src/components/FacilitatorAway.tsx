"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { send } from "@/lib/client";
import Chips from "./Chips";

export type AwayCohort = { id: string; label: string; sessions: { week: number; date: string }[] };
export type AwayRequest = { id: string; cohort: string; week: number; status: string; outcome: string; note: string };

const day = (date: string) => (date ? new Date(`${date}T12:00:00Z`).toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }) : "");

// "Can't make a session", from a facilitator's More menu. An admin then puts
// in a substitute or moves the session; fellows hear nothing until they do.
export default function FacilitatorAway({ cohorts, facilitators, requests }: { cohorts: AwayCohort[]; facilitators: { id: string; name: string }[]; requests: AwayRequest[] }) {
  const router = useRouter();
  const [cohort, setCohort] = useState(cohorts[0]?.id ?? "");
  const [week, setWeek] = useState<number | "">("");
  const [note, setNote] = useState("");
  const [sub, setSub] = useState({ subId: "", subName: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const c = cohorts.find((x) => x.id === cohort);

  async function submit() {
    setBusy(true);
    setError("");
    const result = await send("POST", "/api/schedule", { kind: "Can't facilitate", cohort, week, note, ...sub });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setNotice("Sent. An admin will find a substitute or move the session. Your fellows aren't told until then.");
    setWeek("");
    setNote("");
    setSub({ subId: "", subName: "" });
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {requests.length > 0 && (
        <ul className="space-y-2">
          {requests.map((r) => (
            <li key={r.id} className="rounded-xl bg-paper px-4 py-3 text-[14px]">
              <p>
                <span className="font-semibold">
                  {r.cohort}, week {r.week}
                </span>
                <span
                  className={`ml-2 rounded-full px-2 text-[12px] leading-[20px] font-semibold ${r.status === "Approved" ? "bg-live/15 text-live" : r.status === "Declined" ? "bg-danger/10 text-danger" : "bg-black/[0.06] text-text-secondary"}`}
                >
                  {r.status === "Pending" ? "Waiting for an admin" : r.status}
                </span>
              </p>
              {r.outcome && <p className="mt-0.5 text-[13px] text-text-secondary">{r.outcome}</p>}
            </li>
          ))}
        </ul>
      )}

      {cohorts.length > 1 && (
        <Chips label="Cohort" options={cohorts.map((x) => x.id)} value={cohort} onChange={(v) => (setCohort(v), setWeek(""))} format={(id) => cohorts.find((x) => x.id === id)?.label ?? ""} />
      )}
      {c && (
        <Chips
          label="Which session can't you make?"
          options={c.sessions.map((s) => s.week)}
          value={week}
          onChange={setWeek}
          format={(w) => `Week ${w} · ${day(c.sessions.find((s) => s.week === w)?.date ?? "")}`}
        />
      )}
      {week !== "" && (
        <>
          <label className="block">
            <span className="text-[13px] font-semibold">Note</span>
            <span className="ml-1.5 text-[12.5px] text-muted">optional</span>
            <textarea className="field mt-1.5" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <div>
            <p className="mb-1.5 text-[13px] font-semibold">
              Someone who could fill in?<span className="ml-1.5 font-normal text-muted">optional</span>
            </p>
            <Chips size="sm" options={facilitators.map((f) => f.id)} value={sub.subId} onChange={(id) => setSub({ subId: id, subName: "" })} format={(id) => facilitators.find((f) => f.id === id)?.name ?? ""} />
            <input
              className="field mt-2 max-w-[320px] px-3 py-1.5 text-[13.5px]"
              placeholder="Or type someone else's name"
              aria-label="Someone else who could fill in"
              value={sub.subName}
              onChange={(e) => setSub({ subId: "", subName: e.target.value })}
            />
          </div>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={submit}>
            {busy ? "Sending…" : "Let the organizers know"}
          </button>
        </>
      )}
      {notice && <p className="text-[13.5px] font-semibold text-live">{notice}</p>}
      {error && <p className="text-[13.5px] text-danger">{error}</p>}
    </div>
  );
}
