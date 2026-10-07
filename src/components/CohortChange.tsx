"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { send } from "@/lib/client";

export type CohortOption = { id: string; name: string; line: string; track: string; members: number };
export type CohortRequest = { id: string; status: string; toName: string; reason: string; sent: string } | null;

// "Change cohort", from the More menu: asking to move to another cohort for
// good. An admin decides, and the fellow gets an email either way.
export default function CohortChange({ current, options, request, capacity }: { current: string; options: CohortOption[]; request: CohortRequest; capacity: number }) {
  const router = useRouter();
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const open = request && request.status === "Pending";

  async function submit() {
    setBusy(true);
    setError("");
    const result = await send("POST", "/api/requests", { kind: "Permanent change", to, reason });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setNotice("Sent. An admin will look at it, and you'll get an email once it's decided.");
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
      <p className="text-[14px] text-text-secondary">You&apos;re in {current}.</p>

      {request && (
        <div className="rounded-xl bg-paper px-4 py-3 text-[14px]">
          <p>
            <span className="font-semibold">You requested a move to {request.toName}</span>
            <span
              className={`ml-2 rounded-full px-2 text-[12px] leading-[20px] font-semibold ${request.status === "Approved" ? "bg-live/15 text-live" : request.status === "Declined" ? "bg-danger/10 text-danger" : "bg-black/[0.06] text-text-secondary"}`}
            >
              {request.status === "Pending" ? "Waiting for approval" : request.status}
            </span>
          </p>
          {request.sent && <p className="mt-0.5 text-[12.5px] text-muted">Sent {request.sent}</p>}
          {request.reason && <p className="mt-1 text-[13px] text-text-secondary">{request.reason}</p>}
          {open && (
            <button type="button" className="mt-1.5 text-[13px] font-semibold text-accent hover:underline" onClick={() => withdraw(request.id)}>
              Withdraw
            </button>
          )}
        </div>
      )}

      <fieldset>
        <legend className="mb-2 text-[13px] font-semibold">Move to</legend>
        <div className="space-y-2">
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              aria-pressed={to === o.id}
              onClick={() => setTo(o.id)}
              className={`block w-full rounded-xl border px-3.5 py-2.5 text-left ${to === o.id ? "border-accent bg-accent/[0.06] ring-1 ring-accent" : "border-line hover:border-accent"}`}
            >
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="text-[14px] font-semibold">
                  {o.name}
                  {o.track && <span className="ml-2 text-[12px] font-normal text-muted">{o.track}</span>}
                </span>
                <span className={`text-[12.5px] font-semibold tabular-nums ${o.members >= capacity ? "text-danger" : ""}`}>
                  {o.members} of {capacity} fellows
                </span>
              </span>
              <span className="block text-[12.5px] text-muted">{o.line}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <label className="block">
        <span className="text-[13px] font-semibold">Reason</span>
        <span className="ml-1.5 text-[12.5px] text-muted">optional</span>
        <textarea className="field mt-1.5" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>

      <div>
        {open && <p className="mb-2 text-[12.5px] text-muted">Sending replaces your earlier request.</p>}
        <button type="button" className="btn btn-primary" disabled={busy || !to} onClick={submit}>
          {busy ? "Sending…" : "Request cohort change"}
        </button>
      </div>
      {notice && <p className="text-[13.5px] font-semibold text-live">{notice}</p>}
      {error && <p className="text-[13.5px] text-danger">{error}</p>}
    </div>
  );
}
