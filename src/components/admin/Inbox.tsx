"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Reminder } from "@/lib/data";
import { send } from "@/lib/client";
import { AUDIENCES } from "@/lib/schema";

// Write a reminder that shows up in people's inbox (the bell in the top
// bar) until each of them marks it done.
export default function AdminInbox({ reminders, cohorts }: { reminders: (Reminder & { done: number })[]; cohorts: { id: string; name: string }[] }) {
  const router = useRouter();
  const empty = { title: "", message: "", link: "", audience: "Everyone", cohort: "" };
  const [f, setF] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  async function post(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const result = await send("POST", "/api/admin/reminders", f);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setF(empty);
    router.refresh();
  }

  async function remove(r: Reminder) {
    if (!confirm(`Remove "${r.title}" from everyone's inbox?`)) return;
    const result = await send("DELETE", "/api/admin/reminders", { id: r.id });
    if (!result.ok) return setError(result.error);
    router.refresh();
  }

  const who = (r: Reminder) => [r.audience === "Everyone" ? "Everyone" : r.audience, cohorts.find((c) => c.id === r.cohortId)?.name].filter(Boolean).join(" in ");

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,420px)_1fr]">
      <form onSubmit={post} className="card space-y-4 p-5">
        <h2 className="text-[17px] font-semibold">New reminder</h2>
        <label className="block">
          <span className="text-[13px] font-semibold">Title</span>
          <input className="field mt-1" required value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="We need your Discord ID" />
        </label>
        <label className="block">
          <span className="text-[13px] font-semibold">Message</span>
          <textarea className="field mt-1" rows={4} value={f.message} onChange={(e) => set("message", e.target.value)} placeholder="Optional details" />
        </label>
        <label className="block">
          <span className="text-[13px] font-semibold">Link</span>
          <input className="field mt-1" type="url" value={f.link} onChange={(e) => set("link", e.target.value)} placeholder="Optional, e.g. a form to fill in" />
        </label>
        <fieldset>
          <legend className="text-[13px] font-semibold">Send to</legend>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {AUDIENCES.map((a) => (
              <button
                key={a}
                type="button"
                aria-pressed={f.audience === a}
                onClick={() => set("audience", a)}
                className={`border px-3 py-1.5 text-[13px] font-semibold ${f.audience === a ? "border-accent bg-accent text-white" : "border-line text-text-secondary hover:border-accent"}`}
              >
                {a}
              </button>
            ))}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {[{ id: "", name: "All cohorts" }, ...cohorts].map((c) => (
              <button
                key={c.id || "all"}
                type="button"
                aria-pressed={f.cohort === c.id}
                onClick={() => set("cohort", c.id)}
                className={`border px-3 py-1.5 text-[13px] font-semibold ${f.cohort === c.id ? "border-accent bg-accent text-white" : "border-line text-text-secondary hover:border-accent"}`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </fieldset>
        {error && <p className="text-[13px] text-danger">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy || !f.title.trim()}>
          {busy ? "Sending…" : "Send reminder"}
        </button>
      </form>

      <div>
        <h2 className="text-[17px] font-semibold">Sent</h2>
        {reminders.length === 0 && <p className="mt-2 text-[15px] text-muted">Nothing sent yet.</p>}
        <ul className="mt-3 space-y-2.5">
          {reminders.map((r) => (
            <li key={r.id} className="card px-5 py-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold">{r.title}</p>
                  <p className="text-[12.5px] text-muted">
                    To {who(r)} · {new Date(r.created).toLocaleDateString("en-CA", { month: "short", day: "numeric" })} · {r.done} marked done
                  </p>
                  {r.message && <p className="mt-1.5 text-[14px] whitespace-pre-wrap text-text-secondary">{r.message}</p>}
                  {r.link && (
                    <a href={r.link} target="_blank" rel="noopener noreferrer" className="mt-1 block truncate text-[13px] text-accent hover:underline">
                      {r.link}
                    </a>
                  )}
                </div>
                <button type="button" className="shrink-0 text-[13px] font-semibold text-muted hover:text-danger" onClick={() => remove(r)}>
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
