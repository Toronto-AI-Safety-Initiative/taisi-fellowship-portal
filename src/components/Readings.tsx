"use client";

import { useEffect, useRef, useState } from "react";
import type { Reading, ReadingLog } from "@/lib/data";
import { send, useAutosave, type SaveState } from "@/lib/client";
import Markdown from "./Markdown";

// The week's readings, grouped by section in the order set in the admin
// view. Fellows can mark each one done, rate it, and log how long it took;
// facilitators see the list alone.
export default function Readings({ readings, logs, editable }: { readings: Reading[]; logs: ReadingLog[]; editable: boolean }) {
  const sections: { name: string; items: Reading[] }[] = [];
  for (const r of readings) {
    const section = sections.find((s) => s.name === r.section);
    if (section) section.items.push(r);
    else sections.push({ name: r.section, items: [r] });
  }
  const byReading = new Map(logs.map((l) => [l.readingId, l]));

  if (!readings.length) return <p className="text-[15px] text-muted">No readings have been posted for this week yet.</p>;

  return (
    <div className="space-y-8">
      {sections.map((s) => (
        <section key={s.name}>
          <h3 className="mb-2.5 text-[12px] font-semibold tracking-[0.14em] text-muted uppercase">{s.name}</h3>
          <ul className="space-y-2">
            {s.items.map((r) => (
              <ReadingItem key={r.id} reading={r} log={byReading.get(r.id)} editable={editable} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

type Draft = { rating: number | null; minutes: number | null; done: boolean };

function ReadingItem({ reading, log, editable }: { reading: Reading; log?: ReadingLog; editable: boolean }) {
  const [draft, setDraft] = useState<Draft>({ rating: log?.rating ?? null, minutes: log?.minutes ?? null, done: log?.done ?? false });
  const { state, error } = useAutosave(draft, (d) => send("PUT", "/api/logs", { reading: reading.id, ...d }), 400);
  // Lets the "Get started" checklist keep its reading count current.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("reading-done", { detail: { id: reading.id, done: draft.done } }));
  }, [reading.id, draft.done]);

  return (
    <li className={`card flex items-start gap-3 px-4 py-3 transition-colors ${draft.done ? "bg-card/60" : ""}`}>
      <SiteIcon url={reading.url} />
      <div className="min-w-0 flex-1">
        {reading.url ? (
          <a href={reading.url} target="_blank" rel="noopener noreferrer" className="text-[15px] leading-snug font-semibold text-text hover:text-accent">
            {reading.title}
            <svg className="ml-1.5 inline-block align-[-1px] text-accent" width="11" height="11" viewBox="0 0 12 12" aria-hidden>
              <path d="M4 2h6v6M10 2L3 9" fill="none" stroke="currentColor" strokeWidth="1.6" />
            </svg>
          </a>
        ) : (
          <span className="text-[15px] leading-snug font-semibold">{reading.title}</span>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted">
          {!!draft.minutes && <span>took you {draft.minutes} min</span>}
          {editable && <Stars value={draft.rating} onChange={(rating) => setDraft((d) => ({ ...d, rating }))} label={reading.title} />}
          {editable && <SaveNote state={state} error={error} />}
        </div>
        {reading.note && (
          <div className="mt-1 text-text-secondary">
            <Markdown small>{reading.note}</Markdown>
          </div>
        )}
        {reading.parts.length > 0 && <Parts parts={reading.parts} />}
      </div>

      {reading.time && (
        <span className="mt-0.5 shrink-0 rounded-full bg-accent px-2.5 py-1 text-[12px] leading-none font-semibold whitespace-nowrap text-white tabular-nums">
          {reading.time}
        </span>
      )}
      {editable && (
        <div className="flex shrink-0 items-start gap-1">
          <button
            type="button"
            aria-pressed={draft.done}
            onClick={() => setDraft((d) => ({ ...d, done: !d.done }))}
            title={draft.done ? "Click to mark unread" : "Mark as read"}
            className={`flex h-8 items-center gap-1.5 border px-2.5 text-[12.5px] font-semibold transition-colors ${
              draft.done ? "border-accent bg-accent text-white" : "border-line text-muted hover:border-accent hover:text-accent"
            }`}
          >
            {draft.done && (
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
                <path d="M2 6.5l2.5 2.5L10 3.5" fill="none" stroke="currentColor" strokeWidth="2" />
              </svg>
            )}
            {draft.done ? "Read" : "Mark read"}
          </button>
          <TimeMenu minutes={draft.minutes} onChange={(minutes) => setDraft((d) => ({ ...d, minutes }))} title={reading.title} />
        </div>
      )}
    </li>
  );
}

// The ⋯ menu: log (or clear) how long the reading took.
function TimeMenu({ minutes, onChange, title }: { minutes: number | null; onChange: (m: number | null) => void; title: string }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(minutes === null ? "" : String(minutes));
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  function save(e: React.FormEvent) {
    e.preventDefault();
    const n = Math.round(Number(value));
    onChange(value.trim() === "" || !Number.isFinite(n) ? null : Math.min(Math.max(n, 0), 1440));
    setOpen(false);
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => {
          setValue(minutes === null ? "" : String(minutes));
          setOpen((o) => !o);
        }}
        aria-label={`More options for ${title}`}
        aria-expanded={open}
        className="flex h-8 w-8 items-center justify-center text-muted hover:text-accent"
      >
        <svg width="16" height="4" viewBox="0 0 16 4" aria-hidden>
          <circle cx="2" cy="2" r="1.6" fill="currentColor" />
          <circle cx="8" cy="2" r="1.6" fill="currentColor" />
          <circle cx="14" cy="2" r="1.6" fill="currentColor" />
        </svg>
      </button>
      {open && (
        <form onSubmit={save} className="card absolute right-0 z-30 mt-1 w-[220px] p-3 shadow-[0_14px_32px_rgba(60,30,10,0.14)]">
          <label className="text-[13px] font-semibold" htmlFor={`time-${title}`}>
            How long did it take?
          </label>
          <div className="mt-1.5 flex items-center gap-2">
            <input
              id={`time-${title}`}
              type="number"
              inputMode="numeric"
              min={0}
              max={1440}
              autoFocus
              className="field w-[90px] px-2 py-1.5 tabular-nums"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
            <span className="text-[13px] text-muted">minutes</span>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button type="submit" className="btn btn-primary px-3 py-1.5 text-[13px]">
              Save
            </button>
            {minutes !== null && (
              <button
                type="button"
                className="px-2 text-[13px] font-semibold text-muted hover:text-accent"
                onClick={() => {
                  onChange(null);
                  setOpen(false);
                }}
              >
                Clear
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

// A reading made of several pieces, like the videos in a playlist.
function Parts({ parts }: { parts: Reading["parts"] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-1.5">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex items-center gap-1.5 text-[13px] font-semibold text-accent">
        {parts.length} parts
        <svg width="10" height="7" viewBox="0 0 12 8" aria-hidden className={open ? "rotate-180" : ""}>
          <path d="M1 1l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      </button>
      {open && (
        <ol className="mt-1.5 space-y-1 text-[14px]">
          {parts.map((p, i) => (
            <li key={i}>
              {p.url ? (
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="text-text hover:text-accent">
                  {p.title} <span className="text-accent">↗</span>
                </a>
              ) : (
                p.title
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

// The site's own icon, so readings are easy to tell apart at a glance.
// Fetched from Google's favicon service by domain only.
function SiteIcon({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  let host = "";
  try {
    host = url ? new URL(url).hostname : "";
  } catch {}
  return (
    <span className="mt-[3px] flex h-[18px] w-[18px] shrink-0 items-center justify-center">
      {host && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`https://www.google.com/s2/favicons?domain=${host}&sz=64`} alt="" width={18} height={18} onError={() => setFailed(true)} />
      ) : (
        <svg width="14" height="14" viewBox="0 0 20 20" className="text-muted" aria-hidden>
          <path d="M5 2h7l4 4v12H5z M12 2v4h4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      )}
    </span>
  );
}

function Stars({ value, onChange, label }: { value: number | null; onChange: (v: number | null) => void; label: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? 0;
  return (
    <div className="flex items-center" role="radiogroup" aria-label={`Rate ${label}`} onMouseLeave={() => setHover(null)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} out of 5`}
          title={value === n ? "Click again to clear" : `${n} out of 5`}
          className="p-0.5"
          onMouseEnter={() => setHover(n)}
          onClick={() => onChange(value === n ? null : n)}
        >
          <svg width="15" height="15" viewBox="0 0 20 20" aria-hidden>
            <path
              d="M10 1.8l2.5 5.3 5.7.7-4.2 4 1.1 5.7L10 14.7l-5.1 2.8 1.1-5.7-4.2-4 5.7-.7z"
              fill={n <= shown ? "var(--color-amber)" : "none"}
              stroke={n <= shown ? "var(--color-amber-deep)" : "rgba(90,60,30,0.3)"}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      ))}
    </div>
  );
}

export function SaveNote({ state, error }: { state: SaveState; error: string }) {
  if (state === "saving") return <span className="text-[12px] text-muted">Saving…</span>;
  if (state === "error")
    return (
      <span className="text-[12px] text-danger" role="alert">
        {error || "Not saved"}
      </span>
    );
  return null;
}
