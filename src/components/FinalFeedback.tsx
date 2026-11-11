"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Likert } from "@/app/confirm/ConfirmForm";
import { send } from "@/lib/client";
import {
  SESSION_PART,
  SURVEY_PART,
  asked,
  commentKey,
  commentLines,
  missing,
  otherKey,
  rowKey,
  type Answers,
  type Question,
  type Section,
  type SurveyWeek,
} from "@/lib/finalSurvey";
import { Star } from "./Chips";

// The end of fellowship feedback: the week 6 session feedback as one tile,
// then the questions about the whole fellowship as another. Answers are kept
// in this browser as a draft. Sending saves the fellowship part
// (/api/final-survey) and the session part (/api/feedback, with their name);
// sending again updates both.
// On a page of its own (`page`), each tile is a card.
export default function FinalFeedback({ cohortId, weeks, onSent, page = false }: { cohortId: string | null; weeks: SurveyWeek[]; onSent?: () => void; page?: boolean }) {
  const storageKey = `portal:draft:final:${cohortId}`;
  const [state, setState] = useState<{ answers: Answers; edit: string; sentAs: string }>({ answers: {}, edit: "", sentAs: "" });
  // The draft is read once the page is in the browser (the server can't see
  // it), and only saved after that, so an empty first render never
  // overwrites it.
  const [loaded, setLoaded] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const answers = state.answers;
  const serialized = JSON.stringify(answers);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
      if (saved && typeof saved === "object" && saved.answers) setState({ answers: saved.answers, edit: saved.edit ?? "", sentAs: saved.sentAs ?? "" });
    } catch {}
    setLoaded(true);
  }, [storageKey]);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {}
  }, [storageKey, state, loaded]);

  const set = (id: string, v: unknown) => {
    setNotice("");
    setState((s) => ({ ...s, answers: { ...s.answers, [id]: v } }));
  };
  const gaps = [...missing(SESSION_PART, answers, []), ...missing(SURVEY_PART, answers, weeks)];
  // Once they've tried to send, unanswered starred questions are marked.
  const flagged = tried ? new Set(gaps.map((q) => q.id)) : new Set<string>();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setTried(true);
    if (gaps.length) {
      setError(`Answer every starred question. ${gaps.length === 1 ? "1 is" : `${gaps.length} are`} left.`);
      document.getElementById(`final-${gaps[0].id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setBusy(true);
    const survey = await send("POST", "/api/final-survey", { answers });
    if (!survey.ok) {
      setBusy(false);
      return setError(survey.error);
    }
    const session = await send<{ edit?: string }>("POST", "/api/feedback", {
      kind: "session",
      week: 6,
      cohort: cohortId,
      includeName: true,
      ...Object.fromEntries(SESSION_PART.flatMap((s) => s.questions).map((q) => [q.id, answers[q.id]])),
      comments: commentLines(SESSION_PART, answers, []),
      edit: state.edit || undefined,
    });
    setBusy(false);
    if (!session.ok) return setError(session.error);
    setNotice(state.sentAs ? "Your answers are updated." : "Sent. Thank you! You can come back to change your answers.");
    setState((s) => ({ ...s, edit: session.data.edit ?? s.edit, sentAs: serialized }));
    window.dispatchEvent(new CustomEvent("feedback-sent", { detail: { week: 6 } }));
    onSent?.();
  }

  const sent = !!state.sentAs;
  const unchanged = sent && serialized === state.sentAs;
  const tile = page ? "card space-y-5 p-4 sm:p-6" : "space-y-5 rounded-2xl border border-line p-4 sm:p-5";
  return (
    <form className="space-y-5" onSubmit={submit} noValidate>
      <div className={tile}>
        <h3 className="text-[17px] font-semibold">Week 6 feedback</h3>
        <Sections sections={SESSION_PART} weeks={[]} answers={answers} set={set} flagged={flagged} />
      </div>
      <div className={tile}>
        <div>
          <h3 className="text-[19px] leading-snug font-semibold">Congratulations on completing 6 weeks with TAISI</h3>
          <p className="mt-1.5 text-[14px] text-text-secondary">We&apos;re excited to support you through the next leg of your journey.</p>
        </div>
        <Sections sections={SURVEY_PART} weeks={weeks} answers={answers} set={set} flagged={flagged} />
      </div>
      <div className="pt-1">
        {error && (
          <p className="mb-3 text-sm text-danger" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="mb-3 text-sm font-semibold text-live" role="status">
            {notice}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-primary" disabled={busy || unchanged}>
            {busy ? "Sending…" : sent ? "Update response" : "Send"}
          </button>
          {unchanged && !notice && <span className="text-[13px] text-muted">Sent. Change an answer to update it.</span>}
        </div>
      </div>
    </form>
  );
}

type Setter = (id: string, v: unknown) => void;

function Sections({ sections, weeks, answers, set, flagged }: { sections: Section[]; weeks: SurveyWeek[]; answers: Answers; set: Setter; flagged: Set<string> }) {
  return (
    <>
      {sections.map((s, i) => (
        <section key={s.title ?? i} className={`space-y-5 ${s.title ? "border-t border-line pt-5" : ""}`}>
          {s.title && <h4 className="text-[12px] font-semibold tracking-[0.1em] text-muted uppercase">{s.title}</h4>}
          {s.questions
            .filter((q) => asked(q, answers))
            .map((q) => (
              <Item key={q.id} q={q} weeks={weeks} answers={answers} set={set} flagged={flagged.has(q.id)} />
            ))}
        </section>
      ))}
    </>
  );
}

function Item({ q, weeks, answers, set, flagged }: { q: Question; weeks: SurveyWeek[]; answers: Answers; set: Setter; flagged: boolean }) {
  // A single scale gets its comment button beside the question; grids and
  // readings get one per row instead.
  const commentable = q.kind === "scale" || !!q.comment;
  return (
    <div id={`final-${q.id}`} className="scroll-mt-24">
      {q.blurb && (
        <div className="mb-3 space-y-2 rounded-xl bg-accent/[0.06] px-4 py-3 text-[14px] leading-relaxed text-text">
          {q.blurb.split("\n").map((p) => (
            <p key={p}>{withLinks(p)}</p>
          ))}
        </div>
      )}
      <Comment id={commentKey(q.id)} answers={answers} set={set} label={q.text} enabled={commentable}>
        {(button) => (
          <>
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm font-semibold">
                {q.text}
                {q.required && <Star />}
              </p>
              {button}
            </div>
            {q.help && <span className="mt-0.5 block text-[13px] text-muted">{q.help}</span>}
            <div className="mt-2">
              <Answer q={q} weeks={weeks} answers={answers} set={set} />
            </div>
          </>
        )}
      </Comment>
      {flagged && <p className="mt-1.5 text-[12.5px] font-semibold text-danger">This one is required.</p>}
    </div>
  );
}

// Text with [words](url) links, opened in a new tab.
function withLinks(text: string) {
  return text.split(/(\[[^\]]+\]\([^)]+\))/).map((part, i) => {
    const m = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    return m ? (
      <a key={i} href={m[2]} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent underline underline-offset-2">
        {m[1]}
      </a>
    ) : (
      part
    );
  });
}

// An optional comment: a small button that opens a text box under the
// question. Closed until pressed; stays marked once something is written.
function Comment({
  id,
  answers,
  set,
  label,
  enabled = true,
  compact = false,
  children,
}: {
  id: string;
  answers: Answers;
  set: Setter;
  label: string;
  enabled?: boolean;
  compact?: boolean;
  children: (button: React.ReactNode) => React.ReactNode;
}) {
  const text = (answers[id] as string | undefined) ?? "";
  const filled = !!text.trim();
  const [open, setOpen] = useState(filled);
  // A comment loaded with the draft opens its box.
  useEffect(() => {
    if (filled) setOpen(true);
  }, [filled]);
  if (!enabled) return <>{children(null)}</>;
  const button = (
    <button
      type="button"
      onClick={() => setOpen((o) => !o)}
      aria-expanded={open}
      aria-label={`Comment on ${label}`}
      title="Add a comment"
      className={`flex h-7 shrink-0 items-center gap-1 rounded-full text-[12px] font-semibold transition-colors ${compact ? "w-7 justify-center" : "px-2"} ${
        open || filled ? "bg-accent/10 text-accent" : "text-muted hover:bg-accent/5 hover:text-accent"
      }`}
    >
      <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden>
        <path d="M2.5 3h11v7.5h-6l-3 2.5v-2.5h-2z" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
      {!compact && "Comment"}
    </button>
  );
  return (
    <>
      {children(button)}
      {open && <textarea className="field mt-2" rows={2} autoFocus={!filled} aria-label={`Comment on ${label}`} placeholder="Anything to add? (optional)" value={text} onChange={(e) => set(id, e.target.value)} />}
    </>
  );
}

function Answer({ q, weeks, answers, set }: { q: Question; weeks: SurveyWeek[]; answers: Answers; set: Setter }) {
  const value = answers[q.id];
  const onChange = (v: unknown) => set(q.id, v);
  switch (q.kind) {
    case "scale":
      return <Likert label={q.text} labels={q.labels} numbersOnly={q.numbersOnly} from={q.from} value={typeof value === "number" ? value : null} onChange={onChange} />;
    case "choice": {
      const picked = typeof value === "string" ? value : "";
      return (
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={q.text}>
          {q.choices.map((c) => (
            <Pick key={c} on={picked === c} role="radio" onClick={() => onChange(picked === c ? "" : c)}>
              {c}
            </Pick>
          ))}
        </div>
      );
    }
    case "multi": {
      const picked = Array.isArray(value) ? (value as string[]) : [];
      const full = !!q.max && picked.length >= q.max;
      return (
        <>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={q.text}>
            {q.choices.map((c) => {
              const on = picked.includes(c);
              return (
                <Pick key={c} on={on} disabled={full && !on} onClick={() => onChange(on ? picked.filter((x) => x !== c) : [...picked, c])}>
                  {c}
                </Pick>
              );
            })}
          </div>
          {q.max && (
            <p className="mt-1.5 text-[12.5px] text-muted">
              {picked.length} of {q.max} picked
            </p>
          )}
          {q.other && (!q.otherWhen || picked.includes(q.otherWhen)) && (
            <input
              className="field mt-2"
              aria-label={`${q.text} ${q.other}`}
              placeholder={q.other}
              value={(answers[otherKey(q)] as string | undefined) ?? ""}
              onChange={(e) => set(otherKey(q), e.target.value)}
            />
          )}
        </>
      );
    }
    case "grid":
      return (
        <div className="space-y-2">
          {q.rows.map((r) => (
            <Row key={r} id={rowKey(q, r)} label={r} labels={q.labels} answers={answers} set={set}>
              <span className="text-[13.5px] text-text-secondary">{r}</span>
            </Row>
          ))}
        </div>
      );
    case "readings":
      return (
        <div className="space-y-4">
          {weeks.map((w) => (
            <Row key={w.number} id={rowKey(q, w.number)} label={`Week ${w.number} readings`} labels={q.labels} answers={answers} set={set} stacked>
              <span>
                <span className="block text-[13.5px] font-semibold">
                  Week {w.number}: {w.title}
                </span>
                {w.readings.length > 0 && <span className="mt-0.5 block text-[12.5px] leading-snug text-muted">{w.readings.join(" · ")}</span>}
              </span>
            </Row>
          ))}
        </div>
      );
    case "text":
      return <textarea className="field" rows={3} aria-label={q.text} value={typeof value === "string" ? value : ""} onChange={(e) => onChange(e.target.value)} />;
  }
}

// One row of a grid: its label, a 1 to 5 scale and a comment button. Side by
// side, or `stacked` with the scale under a longer label.
function Row({
  id,
  label,
  labels,
  answers,
  set,
  stacked = false,
  children,
}: {
  id: string;
  label: string;
  labels: readonly string[];
  answers: Answers;
  set: Setter;
  stacked?: boolean;
  children: React.ReactNode;
}) {
  const v = answers[id];
  const scale = <Likert label={label} labels={labels} numbersOnly value={typeof v === "number" ? v : null} onChange={(x) => set(id, x)} />;
  return (
    <div>
      <Comment id={commentKey(id)} answers={answers} set={set} label={label} compact>
        {(button) =>
          stacked ? (
            <>
              <div className="flex items-start justify-between gap-2">
                {children}
                {button}
              </div>
              <div className="mt-1.5">{scale}</div>
            </>
          ) : (
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto] items-center gap-2">
              {children}
              {scale}
              {button}
            </div>
          )
        }
      </Comment>
    </div>
  );
}

// A tap-to-pick answer, left-aligned so long ones wrap neatly.
function Pick({ on, onClick, disabled, role, children }: { on: boolean; onClick: () => void; disabled?: boolean; role?: "radio"; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={role ? on : undefined}
      aria-pressed={role ? undefined : on}
      disabled={disabled}
      onClick={onClick}
      className={`border px-3 py-1.5 text-left text-[13.5px] font-semibold transition-colors disabled:opacity-40 ${
        on ? "border-accent bg-accent text-white" : "border-line text-text-secondary enabled:hover:border-accent enabled:hover:text-accent"
      }`}
    >
      {children}
    </button>
  );
}

// The button on a fellow's week 6 page: opens the form's own page, and says
// it's done once sent.
export function FinalFeedbackStart({ sent }: { sent: boolean }) {
  const done = sent;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <Link href="/feedback/final" className={`btn ${done ? "btn-secondary" : "btn-primary"}`}>
        {done ? "Edit your answers" : "Start"}
      </Link>
      {done && (
        <span className="flex items-center gap-1.5 text-[13.5px] font-semibold text-live">
          <svg width="13" height="13" viewBox="0 0 12 12" aria-hidden>
            <path d="M2 6.5l2.5 2.5L10 3.5" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
          Sent
        </span>
      )}
    </div>
  );
}
