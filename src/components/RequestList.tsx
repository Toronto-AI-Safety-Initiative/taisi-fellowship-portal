"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { send } from "@/lib/client";
import type { RequestRow } from "@/lib/requests";

// Session requests for admins (all of them) and facilitators (their
// cohort's): open ones with Approve and Decline, then what was decided and
// by whom.
// Facilitators (`admin` false) see permanent changes but can't decide them.
export default function RequestList({ rows, capacity, empty, admin = false }: { rows: RequestRow[]; capacity: number; empty: string; admin?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function decide(id: string, decision: "approve" | "decline") {
    setBusy(id);
    setError("");
    const result = await send("PATCH", "/api/requests", { id, decision });
    setBusy("");
    if (!result.ok) return setError(result.error);
    router.refresh();
  }

  if (!rows.length) return <p className="text-[14px] text-muted">{empty}</p>;
  return (
    <div>
      {error && <p className="mb-2 text-[13px] text-danger">{error}</p>}
      <ul className="card px-4">
        {rows.map((r) => {
          const open = r.status === "Pending" || r.status === "Waiting";
          const full = r.toCount && r.toCount.expected >= capacity;
          return (
            <li key={r.id} className="flex flex-col gap-2 border-b border-line py-3 last:border-b-0 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 text-[14px]">
                <p>
                  <span className="font-semibold">{r.name}</span>
                  <span className="ml-2 text-[13px] text-muted">{r.when}</span>
                  {r.sent && <span className="ml-2 text-[12.5px] text-muted">· sent {r.sent}</span>}
                </p>
                <p className="text-text-secondary">
                  {r.to ? (
                    <>
                      {r.from} → {r.to}
                      <span className="text-muted"> · {r.permanent ? "permanent change" : r.kind === "Can't make it" ? "can't make their own" : "only if the switch works"}</span>
                    </>
                  ) : (
                    <>Can&apos;t make it, not switching</>
                  )}
                </p>
                {r.toCount && open && (
                  <p className={`text-[12.5px] ${full ? "text-danger" : "text-muted"}`}>
                    {r.to} has {r.toCount.expected} of {capacity}{r.permanent ? " fellows" : " expected"}
                    {r.toCount.joining > 1 && `, ${r.toCount.joining - 1} others asking to join`}
                    {r.toCount.leaving > 0 && `, ${r.toCount.leaving} asking to leave`}
                  </p>
                )}
                {r.reason && <p className="mt-0.5 text-[13px] text-text-secondary">&ldquo;{r.reason}&rdquo;</p>}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {open && r.to && r.permanent && !admin ? (
                  <span className="text-right text-[12.5px] text-muted">Waiting for an admin</span>
                ) : open && r.to ? (
                  <>
                    <button type="button" className="btn btn-primary px-3 py-1.5 text-[13px]" disabled={!!busy} onClick={() => decide(r.id, "approve")}>
                      {busy === r.id ? "Saving…" : "Approve"}
                    </button>
                    <button type="button" className="btn btn-secondary px-3 py-1.5 text-[13px]" disabled={!!busy} onClick={() => decide(r.id, "decline")}>
                      Decline
                    </button>
                  </>
                ) : (
                  <span className="text-right text-[12.5px]">
                    <span className={`font-semibold ${r.status === "Approved" ? "text-live" : r.status === "Declined" ? "text-danger" : "text-text-secondary"}`}>
                      {r.status === "Noted" ? "Noted" : r.status}
                    </span>
                    {r.decided && <span className="block text-muted">by {r.decided}</span>}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
