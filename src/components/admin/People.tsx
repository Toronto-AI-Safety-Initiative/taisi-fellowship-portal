"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Chips from "@/components/Chips";
import { send } from "@/lib/client";

export type SignupRequest = { id: string; email: string; name: string; created: string };
export type Candidate = { id: string; role: "fellow" | "facilitator"; name: string; detail: string };
export type FellowProgress = {
  id: string;
  name: string;
  cohort: string;
  account: string; // email they signed up with, or ""
  lastSignIn: string;
  survey0: boolean;
  discord: boolean;
  week1: { done: number; total: number };
  feedbackMissing: number[];
};
export type FacilitatorProgress = { id: string; name: string; cohort: string; account: string; lastSignIn: string };

const FILTERS = ["everyone", "todo", "noAccount"] as const;
type Filter = (typeof FILTERS)[number];
const FILTER_LABEL: Record<Filter, string> = { everyone: "Everyone", todo: "Has something to do", noAccount: "No account yet" };

const outstanding = (f: FellowProgress) =>
  !f.account || !f.survey0 || !f.discord || f.week1.done < f.week1.total || f.feedbackMissing.length > 0;
const day = (iso: string) => (iso ? new Date(iso).toLocaleDateString("en-CA", { month: "short", day: "numeric", timeZone: "America/Toronto" }) : "");

// Who has signed up, sign-ups waiting to be matched to an application, and
// what each fellow still has to do.
export default function People({
  requests,
  candidates,
  fellows,
  facilitators,
}: {
  requests: SignupRequest[];
  candidates: Candidate[];
  fellows: FellowProgress[];
  facilitators: FacilitatorProgress[];
}) {
  const [filter, setFilter] = useState<Filter>("todo");
  const signedUp = fellows.filter((f) => f.account).length;
  const shown = fellows.filter((f) => (filter === "todo" ? outstanding(f) : filter === "noAccount" ? !f.account : true));

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat value={`${signedUp} of ${fellows.length}`} label="fellows have an account" />
        <Stat value={`${facilitators.filter((f) => f.account).length} of ${facilitators.length}`} label="facilitators have an account" />
        <Stat value={String(fellows.filter(outstanding).length)} label="fellows with something to do" />
      </div>

      {requests.length > 0 && (
        <section className="mt-8">
          <h2 className="text-[20px] font-semibold">Sign-up requests</h2>
          <p className="mt-1 text-[14px] text-text-secondary">
            These emails aren&apos;t on any application. Pick who each one is and they&apos;ll get a link to set a password.
          </p>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            {requests.map((r) => (
              <RequestCard key={r.id} request={r} candidates={candidates} />
            ))}
          </div>
        </section>
      )}

      <section className="mt-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-[20px] font-semibold">Fellows</h2>
          <Chips size="sm" options={FILTERS} value={filter} onChange={setFilter} format={(f) => FILTER_LABEL[f]} />
        </div>
        <div className="card mt-3 overflow-x-auto px-4">
          <table className="w-full min-w-[760px] border-collapse text-[14px]">
            <thead>
              <tr className="border-b border-line text-left text-[12px] font-semibold tracking-[0.08em] text-muted uppercase">
                <th className="py-2 pr-4 font-semibold">Fellow</th>
                <th className="py-2 pr-4 font-semibold">Account</th>
                <th className="py-2 pr-4 font-semibold">Survey 0</th>
                <th className="py-2 pr-4 font-semibold">Discord</th>
                <th className="py-2 pr-4 font-semibold">Week 1 readings</th>
                <th className="py-2 font-semibold">Session feedback</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((f) => (
                <tr key={f.id} className="border-b border-line align-top last:border-b-0">
                  <td className="py-2 pr-4">
                    <span className="font-medium">{f.name}</span>
                    {f.cohort && <span className="block text-[12.5px] text-muted">{f.cohort}</span>}
                  </td>
                  <td className="py-2 pr-4">{f.account ? <Done title={f.account}>{f.lastSignIn ? `Last in ${day(f.lastSignIn)}` : "Yes"}</Done> : <Missing />}</td>
                  <td className="py-2 pr-4">{f.survey0 ? <Done /> : <Missing />}</td>
                  <td className="py-2 pr-4">{f.discord ? <Done /> : <Missing />}</td>
                  <td className="py-2 pr-4 tabular-nums">
                    {f.week1.total ? f.week1.done >= f.week1.total ? <Done>All {f.week1.total}</Done> : <Missing>{`${f.week1.done} of ${f.week1.total}`}</Missing> : ""}
                  </td>
                  <td className="py-2">{f.feedbackMissing.length ? <Missing>{`Missing week ${f.feedbackMissing.join(", ")}`}</Missing> : <Done />}</td>
                </tr>
              ))}
              {shown.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-4 text-[14px] text-muted">
                    No one here.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="text-[20px] font-semibold">Facilitators</h2>
        <ul className="card mt-3 divide-y divide-line px-4">
          {facilitators.map((f) => (
            <li key={f.id} className="flex flex-wrap items-baseline justify-between gap-3 py-2 text-[14px]">
              <span>
                <span className="font-medium">{f.name}</span>
                {f.cohort && <span className="ml-2 text-[12.5px] text-muted">{f.cohort}</span>}
              </span>
              {f.account ? <Done title={f.account}>{f.lastSignIn ? `Last in ${day(f.lastSignIn)}` : "Has an account"}</Done> : <Missing>No account yet</Missing>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="card px-4 py-3">
      <p className="text-[24px] font-semibold tabular-nums">{value}</p>
      <p className="text-[13px] text-text-secondary">{label}</p>
    </div>
  );
}

const Done = ({ children, title }: { children?: React.ReactNode; title?: string }) => (
  <span className="text-live" title={title}>
    ✓{children ? <span className="ml-1 text-[13px] text-text-secondary">{children}</span> : null}
  </span>
);
const Missing = ({ children }: { children?: React.ReactNode }) => <span className="text-[13px] text-danger">{children ?? "Not yet"}</span>;

// Finding the person behind a sign-up request: names that share a word with
// what they typed come first.
function RequestCard({ request, candidates }: { request: SignupRequest; candidates: Candidate[] }) {
  const router = useRouter();
  const [query, setQuery] = useState(request.name);
  const [picked, setPicked] = useState<Candidate | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const words = query.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  const matches = candidates
    .map((c) => ({ c, score: words.filter((w) => c.name.toLowerCase().includes(w) || c.detail.toLowerCase().includes(w)).length }))
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score || a.c.name.localeCompare(b.c.name))
    .slice(0, 6)
    .map((m) => m.c);

  async function answer(body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    const result = await send("POST", "/api/admin/requests", { id: request.id, email: request.email, ...body });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    router.refresh();
  }

  return (
    <div className="card p-4">
      <p className="font-semibold">{request.name}</p>
      <p className="text-[13px] text-muted">
        {request.email} · {day(request.created)}
      </p>
      {picked ? (
        <div className="mt-3">
          <p className="text-[14px]">
            Send a setup link to <strong>{request.email}</strong> for <strong>{picked.name}</strong> ({picked.role})?
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" className="btn btn-primary px-3 py-1.5 text-[13px]" disabled={busy} onClick={() => answer({ person: picked.id })}>
              {busy ? "Sending…" : "Yes, send it"}
            </button>
            <button type="button" className="btn btn-secondary px-3 py-1.5 text-[13px]" onClick={() => setPicked(null)}>
              Back
            </button>
          </div>
        </div>
      ) : (
        <>
          <input className="field mt-3 px-3 py-1.5 text-[13.5px]" aria-label="Find who this is" placeholder="Find who this is" value={query} onChange={(e) => setQuery(e.target.value)} />
          <ul className="mt-2 space-y-1">
            {matches.map((c) => (
              <li key={c.id}>
                <button type="button" className="w-full rounded-lg px-2 py-1 text-left text-[14px] hover:bg-paper" onClick={() => setPicked(c)}>
                  {c.name} <span className="text-[12.5px] text-muted">· {c.role}{c.detail ? `, ${c.detail}` : ""}</span>
                </button>
              </li>
            ))}
            {words.length > 0 && matches.length === 0 && <li className="px-2 text-[13px] text-muted">No one without an account matches.</li>}
          </ul>
          <button type="button" className="mt-2 text-[12.5px] font-semibold text-muted hover:text-danger" disabled={busy} onClick={() => answer({ dismiss: true })}>
            Dismiss
          </button>
        </>
      )}
      {error && <p className="mt-2 text-[13px] text-danger">{error}</p>}
    </div>
  );
}
