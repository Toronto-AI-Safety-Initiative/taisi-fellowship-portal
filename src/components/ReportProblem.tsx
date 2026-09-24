"use client";

import { useState } from "react";
import { send } from "@/lib/client";
import Sheet from "./Sheet";

// Pinned to the corner of every page. Sends straight to a GitHub issue.
export default function ReportProblem() {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    setError("");
    // Path only: the query string can hold a sign-in link's token.
    const result = await send("POST", "/api/report", { message, page: window.location.pathname });
    if (result.ok) {
      setState("sent");
      setMessage("");
    } else {
      setState("idle");
      setError(result.error);
    }
  }

  function close() {
    setOpen(false);
    setState("idle");
    setError("");
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed right-3 bottom-3 z-50 inline-flex items-center gap-2 border border-line bg-card px-3 py-2 text-[13px] font-semibold text-accent shadow-[0_6px_20px_rgba(60,30,10,0.12)] hover:border-accent sm:right-5 sm:bottom-5"
      >
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden>
          <path d="M3 1.5v13M3 2.5h9l-2 3 2 3H3" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
        Report a problem
      </button>
      <Sheet
        open={open}
        onClose={close}
        title="Report a problem"
      >
        {state === "sent" ? (
          <div>
            <p className="text-[15px]">Thanks. It's been logged and someone will look at it.</p>
            <button type="button" className="btn btn-secondary mt-5" onClick={close}>
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={submit}>
            <label htmlFor="report-message" className="text-sm font-semibold">
              What happened?
            </label>
            <textarea
              id="report-message"
              className="field mt-1.5"
              rows={5}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
            <p className="mt-2 text-[13px] text-muted">Your name and the page you're on are included so we can follow up.</p>
            {error && <p className="mt-3 text-sm text-danger">{error}</p>}
            <button type="submit" className="btn btn-primary mt-4" disabled={state === "sending" || !message.trim()}>
              {state === "sending" ? "Sending…" : "Send report"}
            </button>
          </form>
        )}
      </Sheet>
    </>
  );
}
