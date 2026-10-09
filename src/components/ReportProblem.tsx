"use client";

import { useEffect, useRef, useState } from "react";
import { send } from "@/lib/client";

// Pinned to the corner of every page, except on phones, where it would
// cover the page. Only the button (and the form while
// it's open) takes clicks, so the folded-away form never covers the page. A small form slides out of the button
// and sends straight to a GitHub issue; the button then says "Submitted"
// for a few seconds.
export default function ReportProblem() {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  // Clicking elsewhere or Escape folds it away; what's typed stays.
  useEffect(() => {
    if (!open) return;
    field.current?.focus();
    const onClick = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (state !== "sent") return;
    const t = setTimeout(() => setState("idle"), 3000);
    return () => clearTimeout(t);
  }, [state]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    setError("");
    // Path only: the query string can hold a sign-in link's token.
    const result = await send("POST", "/api/report", { message, page: window.location.pathname });
    if (result.ok) {
      setState("sent");
      setMessage("");
      setOpen(false);
    } else {
      setState("idle");
      setError(result.error);
    }
  }

  const sent = state === "sent";
  return (
    <div ref={box} className="pointer-events-none fixed print:hidden right-5 bottom-5 z-50 flex flex-col items-end max-sm:hidden">
      <form
        onSubmit={submit}
        aria-hidden={!open}
        inert={!open}
        className={`mb-2 w-[min(340px,calc(100vw-24px))] origin-bottom-right rounded-[16px] border border-line bg-card p-4 shadow-[0_12px_36px_rgba(60,30,10,0.18)] transition-[opacity,transform] duration-200 ease-out ${
          open ? "pointer-events-auto translate-y-0 scale-100 opacity-100" : "translate-y-3 scale-95 opacity-0"
        }`}
      >
        <label htmlFor="report-message" className="text-sm">
          Any suggestions to make the app better, or bugs you ran into?
        </label>
        <textarea
          ref={field}
          id="report-message"
          className="field mt-1.5 rounded-[12px]"
          rows={4}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
        {error && <p className="mt-2 text-sm text-danger">{error}</p>}
        <button type="submit" className="btn btn-primary mt-3 rounded-full px-4 py-1.5 text-[13px]" disabled={state === "sending" || !message.trim()}>
          {state === "sending" ? "Submitting…" : "Submit"}
        </button>
      </form>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`pointer-events-auto inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-[13px] font-semibold shadow-[0_6px_20px_rgba(60,30,10,0.12)] transition-colors duration-300 ${
          sent ? "border-live bg-live text-white" : "border-line bg-card text-accent hover:border-accent"
        }`}
      >
        {sent ? (
          <svg width="14" height="14" viewBox="0 0 12 12" aria-hidden>
            <path d="M2 6.5l2.5 2.5L10 3.5" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
        ) : (
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden>
            <path d="M3 1.5v13M3 2.5h9l-2 3 2 3H3" fill="none" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        )}
        {sent ? "Submitted" : "Submit an issue"}
      </button>
    </div>
  );
}
