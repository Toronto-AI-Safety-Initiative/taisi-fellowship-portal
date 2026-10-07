"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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
  // Folded away unless opened, remembered on this device.
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem("memo-folded") === "0") setOpen(true);
    } catch {}
  }, []);
  const toggle = () => {
    setOpen((o) => {
      try {
        localStorage.setItem("memo-folded", o ? "1" : "0");
      } catch {}
      return !o;
    });
  };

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
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={`memo-${week}`} className="text-[14px] font-semibold">
          Memo to your cohort
          <span className="ml-2 text-[12.5px] font-normal text-muted">Optional</span>
          {!open && saved && <span className="ml-2 text-[12.5px] font-normal text-muted">· Shared</span>}
        </label>
        <button type="button" onClick={toggle} aria-expanded={open} className="text-[12.5px] font-semibold text-muted hover:text-accent">
          {open ? "Hide" : "Show"}
        </button>
      </div>
      <p className="mt-0.5 text-[13px] text-muted">
        Optionally add a memo you&apos;d like fellows to see on their reading page for this week, as they go through the readings.
      </p>
      {open && (
        <>
      <textarea id={`memo-${week}`} className="field mt-2" rows={4} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="mt-2 flex items-center gap-3">
        <button type="button" className="btn btn-primary px-3 py-1.5 text-[13px]" disabled={busy || text === saved} onClick={save}>
          {busy ? "Saving…" : saved ? "Update memo" : "Share memo"}
        </button>
        {text === saved && saved && <span className="text-[12.5px] text-muted">Shared with your cohort</span>}
        {error && <span className="text-[12.5px] text-danger">{error}</span>}
      </div>
        </>
      )}
    </section>
  );
}
