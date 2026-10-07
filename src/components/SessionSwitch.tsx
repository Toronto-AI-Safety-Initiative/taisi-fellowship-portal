"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { send } from "@/lib/client";
import Chips from "./Chips";

// Where a session stands: who's expected, and how many have asked to join or
// leave it for the week.
export type Count = { expected: number; joining: number; leaving: number };
export type SwitchOption = Count & { id: string; name: string; line: string; track: string; finished: boolean };
export type SwitchWeek = { week: number; label: string; own: Count & { name: string; line: string }; options: SwitchOption[] };
export type MyRequest = { id: string; week: number; status: string; kind: string; toName: string; reason: string };

const KINDS = [
  ["Can't make it", "I can't make it", "You'll miss your own session either way."],
  ["Only if I can switch", "Only if I can switch", "If the switch doesn't go through, you come to your own session."],
] as const;

// "Miss or switch a session", from the More menu. A fellow picks one of their
// upcoming sessions, says whether they can make it, and can ask to join
// another cohort that week. Every cohort shows how full it is.
export default function SessionSwitch({ weeks, requests, capacity }: { weeks: SwitchWeek[]; requests: MyRequest[]; capacity: number }) {
  const router = useRouter();
  const [week, setWeek] = useState<number | "">(weeks[0]?.week ?? "");
  const [kind, setKind] = useState<(typeof KINDS)[number][0] | "">("");
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const [tell, setTell] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  if (!weeks.length) return <p className="text-[14.5px] text-muted">You have no sessions coming up.</p>;
  const w = weeks.find((x) => x.week === week);
  const existing = requests.filter((r) => r.week === week);

  async function submit() {
    setBusy(true);
    setError("");
    const result = await send<{ status: string; loop: number }>("POST", "/api/requests", { week, kind, to, reason, tellFacilitator: tell });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setNotice(
      result.data.status === "Approved"
        ? "Approved right away: it completed a loop of switches, so every cohort keeps its numbers. Check your email."
        : result.data.status === "Pending"
          ? "Sent. An admin will look at it, and you'll get an email once it's decided."
          : "Noted.",
    );
    setKind("");
    setTo("");
    setReason("");
    router.refresh();
  }

  async function withdraw(id: string) {
    setError("");
    const result = await send("DELETE", "/api/requests", { id });
    if (!result.ok) return setError(result.error);
    setNotice("Withdrawn.");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <Chips
        label="Session"
        options={weeks.map((x) => x.week)}
        value={week}
        onChange={(v) => {
          setWeek(v);
          setTo("");
          setNotice("");
        }}
        format={(v) => weeks.find((x) => x.week === v)!.label}
      />

      {existing.map((r) => (
        <div key={r.id} className="rounded-xl bg-paper px-4 py-3 text-[14px]">
          <p>
            <span className="font-semibold">{r.status === "Noted" ? "You said you can't make it" : r.toName ? `You requested a switch to ${r.toName}` : r.kind}</span>
            <span className={`ml-2 rounded-full px-2 text-[12px] leading-[20px] font-semibold ${r.status === "Approved" ? "bg-live/15 text-live" : r.status === "Declined" ? "bg-danger/10 text-danger" : "bg-black/[0.06] text-text-secondary"}`}>
              {r.status === "Pending" || r.status === "Waiting" ? "Waiting for an admin" : r.status}
            </span>
          </p>
          {r.reason && <p className="mt-1 text-[13px] text-text-secondary">{r.reason}</p>}
          {(r.status === "Pending" || r.status === "Waiting" || r.status === "Noted") && (
            <button type="button" className="mt-1.5 text-[13px] font-semibold text-accent hover:underline" onClick={() => withdraw(r.id)}>
              Withdraw
            </button>
          )}
        </div>
      ))}

      {w && (
        <>
          <fieldset>
            <legend className="mb-1.5 text-[13px] font-semibold">Can you make your own session?</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {KINDS.map(([value, label, help]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={kind === value}
                  onClick={() => {
                    setKind(value);
                    if (value === "Only if I can switch" && !to) setTo(w.options.find((o) => !o.finished)?.id ?? "");
                  }}
                  className={`rounded-xl border px-3.5 py-2.5 text-left ${kind === value ? "border-accent bg-accent/[0.06] ring-1 ring-accent" : "border-line hover:border-accent"}`}
                >
                  <span className="block text-[14px] font-semibold">{label}</span>
                  <span className="block text-[12.5px] text-muted">{help}</span>
                </button>
              ))}
            </div>
          </fieldset>

          {kind && (
            <fieldset>
              <legend className="mb-1 text-[13px] font-semibold">Switch to another cohort that week</legend>
              <p className="mb-2 text-[12.5px] text-muted">
                Your session: {w.own.line}. <Fill count={w.own} capacity={capacity} />
              </p>
              <div className="space-y-2">
                {kind === "Can't make it" && (
                  <Option on={to === ""} onClick={() => setTo("")}>
                    <span className="text-[14px] font-semibold">Don&apos;t switch</span>
                  </Option>
                )}
                {w.options.map((o) => (
                  <Option key={o.id} on={to === o.id} disabled={o.finished} onClick={() => setTo(o.id)}>
                    <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="text-[14px] font-semibold">
                        {o.name}
                        {o.track && <span className="ml-2 text-[12px] font-normal text-muted">{o.track}</span>}
                      </span>
                      {o.finished ? <span className="text-[12.5px] font-semibold">Finished</span> : <Fill count={o} capacity={capacity} />}
                    </span>
                    <span className="block text-[12.5px] text-muted">{o.line}</span>
                  </Option>
                ))}
              </div>
              {to && (w.options.find((o) => o.id === to)?.expected ?? 0) >= capacity && (
                <p className="mt-2 text-[12.5px] text-text-secondary">
                  That session is full, but you can still ask. An admin can approve it, for example if someone there switches out.
                </p>
              )}
            </fieldset>
          )}

          {kind && (
            <label className="block">
              <span className="text-[13px] font-semibold">Reason</span>
              <span className="ml-1.5 text-[12.5px] text-muted">optional</span>
              <textarea className="field mt-1.5" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
          )}

          {kind === "Can't make it" && (
            <label className="flex items-start gap-2.5 text-[14px]">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-accent" checked={tell} onChange={(e) => setTell(e.target.checked)} />
              <span>Let my facilitator know by email</span>
            </label>
          )}

          {kind && (
            <div>
              {existing.some((r) => r.status !== "Withdrawn" && r.status !== "Declined") && (
                <p className="mb-2 text-[12.5px] text-muted">Sending replaces your earlier request for this week.</p>
              )}
              <button type="button" className="btn btn-primary" disabled={busy || (kind === "Only if I can switch" && !to)} onClick={submit}>
                {busy ? "Sending…" : to ? "Request switch" : "Let us know"}
              </button>
            </div>
          )}
        </>
      )}
      {notice && <p className="text-[13.5px] font-semibold text-live">{notice}</p>}
      {error && <p className="text-[13.5px] text-danger">{error}</p>}
    </div>
  );
}

// "7 of 10 · 2 asking to join"
function Fill({ count, capacity }: { count: Count; capacity: number }) {
  const full = count.expected >= capacity;
  return (
    <span className="text-[12.5px] whitespace-nowrap tabular-nums">
      <span className={full ? "font-semibold text-danger" : "font-semibold text-text"}>
        {count.expected} of {capacity}
        {full && " · full"}
      </span>
      {count.joining > 0 && <span className="text-muted"> · {count.joining} asking to join</span>}
      {count.leaving > 0 && <span className="text-muted"> · {count.leaving} asking to leave</span>}
    </span>
  );
}

function Option({ on, onClick, disabled = false, children }: { on: boolean; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={`block w-full rounded-xl border px-3.5 py-2.5 text-left ${disabled ? "cursor-not-allowed border-line text-muted opacity-60" : on ? "border-accent bg-accent/[0.06] ring-1 ring-accent" : "border-line hover:border-accent"}`}
    >
      {children}
    </button>
  );
}
