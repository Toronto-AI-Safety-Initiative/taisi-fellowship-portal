"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import type { Reading, ReadingLog } from "@/lib/data";
import { send, useAutosave, type SaveState } from "@/lib/client";
import Markdown from "./Markdown";
import Sheet from "./Sheet";

// A reading's own tag, set per reading in the admin view.
function Tag({ text }: { text: string }) {
  if (!text) return null;
  return <span className="reading-tag ml-2 inline-block rounded-full bg-accent/10 px-2 align-[2px] text-[11px] leading-[18px] font-semibold text-accent">{text}</span>;
}

// A small tag beside a section's name, like "Required" for Core.
const SECTION_TAGS: Record<string, string> = { Core: "Required" };

// The week's readings, grouped by section in the order set in the admin
// view, with small headings within a section where readings have one.
// Readings that can be read instead of another are listed under it, open.
// Fellows can mark each one done, rate it, and log how long it took;
// facilitators see the list alone.
export default function Readings({ readings, logs, editable }: { readings: Reading[]; logs: ReadingLog[]; editable: boolean }) {
  // Parts of a reading (like the videos in a series) are listed under it,
  // not on their own.
  const ids = new Set(readings.map((r) => r.id));
  const partsOf = (id: string) => readings.filter((r) => r.partOf === id);
  const standInsFor = (id: string) => readings.filter((r) => r.insteadOf === id);
  const sections: { name: string; items: Reading[] }[] = [];
  for (const r of readings.filter((x) => (!x.partOf || !ids.has(x.partOf)) && (!x.insteadOf || !ids.has(x.insteadOf)))) {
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
          <h3 className="reading-section mb-2.5 flex items-baseline gap-2 text-[12px] font-semibold tracking-[0.14em] text-muted uppercase">
            {s.name}
            {SECTION_TAGS[s.name] && (
              <span className="reading-tag rounded-full bg-accent/10 px-2 text-[11px] leading-[18px] font-semibold tracking-normal text-accent normal-case">{SECTION_TAGS[s.name]}</span>
            )}
            {sectionTime(s.items, partsOf) && <span className="reading-section-time tracking-normal normal-case">· {sectionTime(s.items, partsOf)}</span>}
          </h3>
          <ul className="space-y-2">
            {s.items.map((r, i) => (
              <Fragment key={r.id}>
                {r.heading && r.heading !== s.items[i - 1]?.heading && (
                  <li className={`reading-heading text-[13px] font-semibold text-text-secondary ${i ? "pt-3" : ""}`}>{r.heading}</li>
                )}
                {partsOf(r.id).length ? (
                  <ReadingGroup reading={r} parts={partsOf(r.id)} logs={byReading} editable={editable} />
                ) : (
                  <ReadingItem reading={r} log={byReading.get(r.id)} editable={editable} />
                )}
                {standInsFor(r.id).length > 0 && <StandIns items={standInsFor(r.id)} logs={byReading} editable={editable} />}
              </Fragment>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

// Reading times are free text ("13 min", "35-40 min", "1.5-2 hr",
// "1 hr 15 min"), so a section's total is worked out from whatever each one
// says. Readings with no time, or one that can't be read, are left out of the
// total.
function minutes(time: string): [number, number] | null {
  const m = /(\d+(?:\.\d+)?)(?:\s*[-\u2013]\s*(\d+(?:\.\d+)?))?\s*(hours?|hrs?|h|minutes?|mins?|m)\b(?:\s*(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|m)\b)?/i.exec(time);
  if (!m) return null;
  const hours = /^h/i.test(m[3]);
  // The minutes after an hour count, as in "1 hr 15 min".
  const extra = hours && m[4] ? Number(m[4]) : 0;
  const scale = hours ? 60 : 1;
  const low = Number(m[1]) * scale + extra;
  return [low, (m[2] ? Number(m[2]) * scale : Number(m[1]) * scale) + extra];
}

function duration(total: number) {
  const n = Math.round(total);
  const h = Math.floor(n / 60);
  const m = n % 60;
  return h ? `${h} hr${m ? ` ${m} min` : ""}` : `${m} min`;
}

function sectionTime(items: Reading[], partsOf: (id: string) => Reading[]) {
  const leaves = items.flatMap((r) => (partsOf(r.id).length ? partsOf(r.id) : [r]));
  const times = leaves.map((r) => minutes(r.time)).filter((t): t is [number, number] => !!t);
  if (!times.length) return "";
  const low = times.reduce((a, t) => a + t[0], 0);
  const high = times.reduce((a, t) => a + t[1], 0);
  return low === high ? duration(low) : `${duration(low)} to ${duration(high)}`;
}

// Readings that can be read instead of the one above them. Open to start
// with, and not counted in the section's time.
function StandIns({ items, logs, editable }: { items: Reading[]; logs: Map<string, ReadingLog>; editable: boolean }) {
  const [open, setOpen] = useState(true);
  return (
    <li className="sm:ml-5">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="reading-toggle flex items-center gap-1.5 text-[13px] font-semibold text-accent">
        {items.length === 1 ? "Or look at this instead" : items.length === 2 ? "Or look at either of these instead" : "Or look at any one of these instead"} if you're running low on time
        <svg width="10" height="7" viewBox="0 0 12 8" aria-hidden className={open ? "rotate-180" : ""}>
          <path d="M1 1l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      </button>
      <ul className={`mt-2 space-y-2 border-l-2 border-line pl-3 ${open ? "" : "hidden"}`}>
        {items.map((r) => (
          <ReadingItem key={r.id} reading={r} log={logs.get(r.id)} editable={editable} />
        ))}
      </ul>
    </li>
  );
}

// A reading made of parts: a tile for the whole, which opens to show a full
// tile for each part, each marked read on its own.
function ReadingGroup({ reading, parts, logs, editable }: { reading: Reading; parts: Reading[]; logs: Map<string, ReadingLog>; editable: boolean }) {
  const [open, setOpen] = useState(false);
  const [read, setRead] = useState(() => new Set(parts.filter((p) => logs.get(p.id)?.done).map((p) => p.id)));

  useEffect(() => {
    const onChange = (e: Event) => {
      const { id, done } = (e as CustomEvent<{ id: string; done: boolean }>).detail;
      if (!parts.some((p) => p.id === id)) return;
      setRead((prev) => {
        if (prev.has(id) === done) return prev;
        const next = new Set(prev);
        if (done) next.add(id);
        else next.delete(id);
        return next;
      });
    };
    window.addEventListener("reading-done", onChange);
    return () => window.removeEventListener("reading-done", onChange);
  }, [parts]);

  return (
    <li>
      <div className="card flex items-start gap-3 px-4 py-3">
        <SiteIcon url={reading.url} />
        <div className="min-w-0 flex-1">
          {reading.url ? (
            <a href={reading.url} target="_blank" rel="noopener noreferrer" className="reading-title text-[15px] leading-snug font-semibold text-text hover:text-accent">
              {reading.title}
              <svg className="ml-1.5 inline-block align-[-1px] text-accent" width="11" height="11" viewBox="0 0 12 12" aria-hidden>
                <path d="M4 2h6v6M10 2L3 9" fill="none" stroke="currentColor" strokeWidth="1.6" />
              </svg>
            </a>
          ) : (
            <span className="reading-title text-[15px] leading-snug font-semibold">{reading.title}</span>
          )}
          <Tag text={reading.tag} />
          {reading.note && (
            <div className="mt-1 text-text-secondary">
              <Markdown small>{reading.note}</Markdown>
            </div>
          )}
          <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="reading-toggle flex items-center gap-1.5 text-[13px] font-semibold text-accent">
              {editable ? `${read.size} of ${parts.length} read` : `${parts.length} parts`}
              <svg width="10" height="7" viewBox="0 0 12 8" aria-hidden className={open ? "rotate-180" : ""}>
                <path d="M1 1l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" />
              </svg>
            </button>
            {/* Tags on the parts, counted, so they show while the list is closed. */}
            {[...new Set(parts.map((p) => p.tag).filter(Boolean))].map((tag) => (
              <span key={tag} className="reading-tag rounded-full bg-accent/10 px-2 text-[11px] leading-[18px] font-semibold text-accent">
                {parts.filter((p) => p.tag === tag).length} {tag.toLowerCase()}
              </span>
            ))}
          </span>
        </div>
        {reading.time && (
          <span className="reading-time mt-0.5 shrink-0 rounded-full bg-black/[0.07] px-2.5 py-1 text-[12px] leading-none font-semibold whitespace-nowrap text-text tabular-nums">
            {reading.time}
          </span>
        )}
      </div>
      {/* Kept mounted while closed, so the count above stays right. */}
      <ul className={`mt-2 space-y-2 border-l-2 border-line pl-3 sm:ml-5 ${open ? "" : "hidden"}`}>
        {parts.map((p) => (
          <ReadingItem key={p.id} reading={p} log={logs.get(p.id)} editable={editable} />
        ))}
      </ul>
    </li>
  );
}

type Draft = { rating: number | null; minutes: number | null; done: boolean };

function ReadingItem({ reading, log, editable }: { reading: Reading; log?: ReadingLog; editable: boolean }) {
  const [draft, setDraft] = useState<Draft>({ rating: log?.rating ?? null, minutes: log?.minutes ?? null, done: log?.done ?? false });
  const { state, error } = useAutosave(draft, (d) => send("PUT", "/api/logs", { reading: reading.id, ...d }), 400);
  // A problem they've reported shows as a small warning on the card's corner.
  const [problem, setProblem] = useState(log?.problem ?? false);
  // The quick question after marking it read, while it's running.
  const [asking, setAsking] = useState(false);
  // Lets the "Get started" checklist keep its reading count current.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("reading-done", { detail: { id: reading.id, done: draft.done } }));
  }, [reading.id, draft.done]);

  return (
    <li className={`card relative flex flex-wrap items-start gap-3 px-4 py-3 transition-colors ${draft.done ? "bg-card/60" : ""}`}>
      {problem && (
        <svg width="16" height="15" viewBox="0 0 16 15" className="absolute -top-1.5 -right-1.5" role="img" aria-label="You reported a problem with this reading">
          <title>You reported a problem with this reading</title>
          <path d="M8 1.2l6.8 12.1H1.2z" fill="#f7c600" stroke="#a88400" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M8 5.6v3.6" stroke="#3b2a10" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="8" cy="11.1" r="0.85" fill="#3b2a10" />
        </svg>
      )}
      <SiteIcon url={reading.url} />
      <div className="min-w-0 flex-1">
        {reading.url ? (
          <a href={reading.url} target="_blank" rel="noopener noreferrer" className="reading-title text-[15px] leading-snug font-semibold text-text hover:text-accent">
            {reading.title}
            <svg className="ml-1.5 inline-block align-[-1px] text-accent" width="11" height="11" viewBox="0 0 12 12" aria-hidden>
              <path d="M4 2h6v6M10 2L3 9" fill="none" stroke="currentColor" strokeWidth="1.6" />
            </svg>
          </a>
        ) : (
          <span className="reading-title text-[15px] leading-snug font-semibold">{reading.title}</span>
        )}
        <Tag text={reading.tag} />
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
      </div>

      {reading.time && (
        <span className="reading-time mt-0.5 shrink-0 rounded-full bg-black/[0.07] px-2.5 py-1 text-[12px] leading-none font-semibold whitespace-nowrap text-text tabular-nums">
          {reading.time}
        </span>
      )}
      {editable && (
        <div className="flex shrink-0 items-start gap-1">
          <button
            type="button"
            aria-pressed={draft.done}
            onClick={() => {
              if (!draft.done && timeQuestionOn() && reading.time && !log?.estimate) setAsking(true);
              if (draft.done) setAsking(false);
              setDraft((d) => ({ ...d, done: !d.done }));
            }}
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
          <ReadingMenu
            reading={reading}
            log={log}
            minutes={draft.minutes}
            onChange={(minutes) => setDraft((d) => ({ ...d, minutes }))}
            problem={problem}
            setProblem={setProblem}
          />
        </div>
      )}
      {asking && <TimeQuestion reading={reading} onDone={() => setAsking(false)} />}
    </li>
  );
}

// The ⋯ menu: log (or clear) how long the reading took, give feedback on the
// reading, or flag a problem with it.
function ReadingMenu({
  reading,
  log,
  minutes,
  onChange,
  problem,
  setProblem,
}: {
  reading: Reading;
  log?: ReadingLog;
  minutes: number | null;
  onChange: (m: number | null) => void;
  problem: boolean;
  setProblem: (v: boolean) => void;
}) {
  const title = reading.title;
  const [open, setOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [menuError, setMenuError] = useState("");

  async function toggleProblem() {
    const next = !problem;
    setProblem(next);
    setOpen(false);
    setMenuError("");
    const result = await send("PATCH", "/api/logs", { reading: reading.id, problem: next });
    if (!result.ok) {
      setProblem(!next);
      setMenuError(result.error);
    }
  }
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
          <div className="mt-3 space-y-1 border-t border-line pt-2.5">
            <button
              type="button"
              className="block w-full py-1 text-left text-[13px] font-semibold text-text-secondary hover:text-accent"
              onClick={() => {
                setOpen(false);
                setFeedbackOpen(true);
              }}
            >
              Give feedback on this reading
            </button>
            <button type="button" onClick={toggleProblem} className="block w-full py-1 text-left text-[13px] font-semibold text-text-secondary hover:text-accent">
              {problem ? "Take back the problem report" : "Report a problem with this reading"}
            </button>
            {menuError && <p className="text-[12px] text-danger">{menuError}</p>}
          </div>
        </form>
      )}
      <Sheet open={feedbackOpen} onClose={() => setFeedbackOpen(false)} title="Feedback on this reading" subtitle={title}>
        {feedbackOpen && <ReadingFeedback reading={reading} log={log} onDone={() => setFeedbackOpen(false)} />}
      </Sheet>
    </div>
  );
}

// Feedback on one reading, saved on the person's log for it.
function ReadingFeedback({ reading, log, onDone }: { reading: Reading; log?: ReadingLog; onDone: () => void }) {
  const [text, setText] = useState(log?.feedback ?? "");
  const [agree, setAgree] = useState<number | null>(log?.agree ?? null);
  const [understanding, setUnderstanding] = useState<number | null>(log?.understanding ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  if (sent)
    return (
      <div>
        <p className="text-[15px]">Thanks, that&apos;s been saved.</p>
        <button type="button" className="btn btn-secondary mt-5" onClick={onDone}>
          Close
        </button>
      </div>
    );
  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        const result = await send("PATCH", "/api/logs", { reading: reading.id, feedback: text, agree, understanding });
        setBusy(false);
        if (result.ok) setSent(true);
        else setError(result.error);
      }}
    >
      <label className="block">
        <span className="text-sm font-semibold">Feedback on this reading</span>
        <textarea className="field mt-1.5" rows={5} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <OneToFive
        label="How much do you agree or disagree with the claims made in the reading?"
        low="Strongly disagree"
        high="Strongly agree"
        value={agree}
        onChange={setAgree}
      />
      <OneToFive label="How much do you think this improved your understanding?" low="Not at all" high="A lot" value={understanding} onChange={setUnderstanding} />
      <div>
        {error && (
          <p className="mb-3 text-sm text-danger" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn-primary" disabled={busy || (!text.trim() && agree === null && understanding === null)}>
          {busy ? "Saving…" : "Send"}
        </button>
      </div>
    </form>
  );
}

function OneToFive({ label, low, high, value, onChange }: { label: string; low: string; high: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">
        {label}
        <span className="ml-1.5 font-normal text-muted">optional</span>
      </legend>
      <div className="mt-1.5 flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={value === n}
            onClick={() => onChange(value === n ? null : n)}
            className={`h-9 w-9 border text-[14px] font-semibold tabular-nums ${value === n ? "border-accent bg-accent text-white" : "border-line text-text-secondary hover:border-accent hover:text-accent"}`}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="mt-1 flex w-[196px] justify-between text-[11.5px] text-muted">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </fieldset>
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

// For now (until week 3 is over), marking a reading read asks how long it
// took next to its listed time, to check the estimates. "Don't show again"
// is remembered on the device.
const TIME_QUESTION_UNTIL = "2026-11-01";
const TIME_QUESTION_OFF = "portal:time-question-off";
function timeQuestionOn() {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  if (today > TIME_QUESTION_UNTIL) return false;
  try {
    return localStorage.getItem(TIME_QUESTION_OFF) !== "1";
  } catch {
    return true;
  }
}

function TimeQuestion({ reading, onDone }: { reading: Reading; onDone: () => void }) {
  const [off, setOff] = useState(false);
  const answer = (estimate: string) => {
    onDone();
    send("PATCH", "/api/logs", { reading: reading.id, estimate });
  };
  const choices = [
    ["Less", `Less than ${reading.time}`],
    ["About", `About ${reading.time}`],
    ["More", `More than ${reading.time}`],
  ] as const;
  return (
    <div className="basis-full rounded-xl border border-line bg-paper px-4 py-3">
      <p className="text-[12px] font-semibold tracking-[0.1em] text-muted uppercase">Quick question for this week</p>
      <p className="mt-0.5 text-[14.5px] font-semibold">How long did this reading take?</p>
      <div className="mt-2.5 grid grid-cols-3 gap-2">
        {choices.map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => answer(value)}
            className={`rounded-lg border px-2 py-2 text-[13px] font-semibold hover:border-accent hover:text-accent ${value === "About" ? "border-accent/50 text-text" : "border-line text-text-secondary"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <label className="mt-2.5 flex items-center gap-2 text-[12.5px] text-muted">
        <input
          type="checkbox"
          className="h-3.5 w-3.5 accent-accent"
          checked={off}
          onChange={(e) => {
            setOff(e.target.checked);
            try {
              if (e.target.checked) localStorage.setItem(TIME_QUESTION_OFF, "1");
              else localStorage.removeItem(TIME_QUESTION_OFF);
            } catch {}
          }}
        />
        Don&apos;t show again
      </label>
    </div>
  );
}
