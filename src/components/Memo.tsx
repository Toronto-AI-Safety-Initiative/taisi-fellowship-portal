"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { send } from "@/lib/client";

// Fellows see their facilitator's memo for the week as one box.
export function MemoBox({ text, author }: { text: string; author: string }) {
  if (!text) return null;
  return (
    <section className="card mb-5 border-l-[3px] border-l-accent px-5 py-4">
      <p className="text-[12px] font-semibold tracking-[0.1em] text-muted uppercase">{author ? `From ${author.split(" ")[0]}` : "From your facilitator"}</p>
      <p className="mt-1.5 text-[15px] leading-relaxed whitespace-pre-wrap">{text}</p>
    </section>
  );
}

// The facilitator writes it in one box on their Readings tab.
export function MemoEditor({ cohortId, week, initial }: { cohortId: string; week: number; initial: string }) {
  const router = useRouter();
  const [text, setText] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setBusy(true);
    setError("");
    const result = await send("PUT", "/api/memo", { cohort: cohortId, week, memo: text });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setSaved(text);
    router.refresh();
  }

  return (
    <section className="card mb-5 px-5 py-4">
      <label htmlFor={`memo-${week}`} className="text-[14px] font-semibold">
        Memo to your cohort
      </label>
      <p className="text-[12.5px] text-muted">Fellows see this above this week&apos;s readings.</p>
      <textarea id={`memo-${week}`} className="field mt-2" rows={4} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="mt-2 flex items-center gap-3">
        <button type="button" className="btn btn-primary px-3 py-1.5 text-[13px]" disabled={busy || text === saved} onClick={save}>
          {busy ? "Saving…" : saved ? "Update memo" : "Share memo"}
        </button>
        {text === saved && saved && <span className="text-[12.5px] text-muted">Shared with your cohort</span>}
        {error && <span className="text-[12.5px] text-danger">{error}</span>}
      </div>
    </section>
  );
}
