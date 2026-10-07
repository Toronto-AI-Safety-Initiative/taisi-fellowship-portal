"use client";

import { useEffect, useState } from "react";
import type { SessionFeedbackRow } from "@/lib/data";

// The questions of the end-of-session form, in the form's order.
const QUESTIONS = [
  ["overall", "Overall session rating"],
  ["facilitation", "Facilitation rating"],
  ["facilitatorBetter", "What could your facilitator have done better?"],
  ["facilitatorWell", "Is there anything your facilitator did that worked really well?"],
  ["food", "Food"],
  ["prepTime", "Preparation time"],
  ["workedWell", "What worked well"],
  ["notSoWell", "What was done not so well?"],
  ["suggestions", "Improvement suggestions"],
  ["poorTopic", "Which topic do you think you currently have a poor understanding of, if any?"],
  ["grasped", "Which topic do you think you grasped well?"],
  ["diveDeeper", "Are there any concepts that were mentioned that you'd like to dive deeper into or understand better?"],
  ["comments", "Additional comments"],
] as const;
type Question = (typeof QUESTIONS)[number][0];
const RATINGS = { overall: 10, facilitation: 10, food: 5 } as const;
const isRating = (q: Question): q is keyof typeof RATINGS => q in RATINGS;

type View = { name: string; weeks: number[]; questions: Question[] };
const VIEWS_KEY = "portal:feedback-views";
// The weeks and questions picked, kept so moving around the week sidebar
// doesn't reset them.
const FILTER_KEY = "portal:feedback-filter";

function answer(r: SessionFeedbackRow, q: Question): string {
  if (isRating(q)) return r[q] === null ? "" : `${r[q]} / ${RATINGS[q]}`;
  if (q === "prepTime") return r.prepTime;
  return r.answers[q] ?? "";
}

// A facilitator's cohort feedback: every answer, narrowed to some weeks and
// some questions if they like. A narrowing can be saved as a named view on
// this device, to come back to. It isn't tied to the week open in the
// sidebar.
export default function FacilitatorFeedback({ rows }: { rows: SessionFeedbackRow[] }) {
  const weeks = [...new Set(rows.map((r) => r.week).filter((w): w is number => w !== null))].sort((a, b) => a - b);
  const [pickedWeeks, setWeeks] = useState<number[]>([]);
  const [pickedQuestions, setQuestions] = useState<Question[]>([]);
  const [views, setViews] = useState<View[]>([]);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");

  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(VIEWS_KEY) ?? "[]");
      if (Array.isArray(saved)) setViews(saved);
      const filter = JSON.parse(localStorage.getItem(FILTER_KEY) ?? "null");
      if (filter && Array.isArray(filter.weeks) && Array.isArray(filter.questions)) {
        setWeeks(filter.weeks);
        setQuestions(filter.questions);
      }
    } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(FILTER_KEY, JSON.stringify({ weeks: pickedWeeks, questions: pickedQuestions }));
    } catch {}
  }, [loaded, pickedWeeks, pickedQuestions]);
  const storeViews = (next: View[]) => {
    setViews(next);
    try {
      localStorage.setItem(VIEWS_KEY, JSON.stringify(next));
    } catch {}
  };

  // Nothing picked means all of them.
  const shownWeeks = pickedWeeks.length ? pickedWeeks : weeks;
  const shownQuestions = QUESTIONS.filter(([q]) => !pickedQuestions.length || pickedQuestions.includes(q));
  const shown = rows.filter((r) => r.week === null || shownWeeks.includes(r.week));
  const current = views.find((v) => sameSet(v.weeks, pickedWeeks) && sameSet(v.questions, pickedQuestions));
  const toggle = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

  if (!rows.length) return <p className="text-[15px] text-muted">No feedback from your cohort yet.</p>;

  return (
    <div>
      <div className="card space-y-4 px-5 py-4">
        {views.length > 0 && (
          <div>
            <p className="mb-1.5 text-[13px] font-semibold">Saved views</p>
            <div className="flex flex-wrap gap-1.5">
              {views.map((v) => (
                <span key={v.name} className="flex items-center">
                  <Toggle
                    on={current?.name === v.name}
                    onClick={() => {
                      setWeeks(v.weeks);
                      setQuestions(v.questions);
                    }}
                  >
                    {v.name}
                  </Toggle>
                  <button
                    type="button"
                    aria-label={`Delete the view ${v.name}`}
                    title="Delete this view"
                    className="px-1.5 text-[15px] leading-none text-muted hover:text-danger"
                    onClick={() => storeViews(views.filter((x) => x.name !== v.name))}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}
        <div>
          <p className="mb-1.5 text-[13px] font-semibold">Weeks</p>
          <div className="flex flex-wrap gap-1.5">
            <Toggle on={!pickedWeeks.length} onClick={() => setWeeks([])}>
              All weeks
            </Toggle>
            {weeks.map((w) => (
              <Toggle key={w} on={pickedWeeks.includes(w)} onClick={() => setWeeks(toggle(pickedWeeks, w))}>
                Week {w}
              </Toggle>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-[13px] font-semibold">Questions</p>
          <div className="flex flex-wrap gap-1.5">
            <Toggle on={!pickedQuestions.length} onClick={() => setQuestions([])}>
              All questions
            </Toggle>
            {QUESTIONS.map(([q, label]) => (
              <Toggle key={q} on={pickedQuestions.includes(q)} onClick={() => setQuestions(toggle(pickedQuestions, q))}>
                {short(label)}
              </Toggle>
            ))}
          </div>
        </div>
        {(pickedWeeks.length > 0 || pickedQuestions.length > 0) && (
          <button
            type="button"
            className="text-[13px] font-semibold text-muted hover:text-accent"
            onClick={() => {
              setWeeks([]);
              setQuestions([]);
            }}
          >
            Clear all
          </button>
        )}
        {(pickedWeeks.length > 0 || pickedQuestions.length > 0) && !current && (
          <div>
            {naming ? (
              <form
                className="flex flex-wrap items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const n = name.trim();
                  if (!n) return;
                  storeViews([...views.filter((v) => v.name !== n), { name: n, weeks: pickedWeeks, questions: pickedQuestions }]);
                  setNaming(false);
                  setName("");
                }}
              >
                <input className="field max-w-[260px] px-3 py-1.5 text-[14px]" aria-label="View name" placeholder="Name this view" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
                <button type="submit" className="btn btn-primary px-3 py-1.5 text-[13px]" disabled={!name.trim()}>
                  Save
                </button>
                <button type="button" className="text-[13px] font-semibold text-muted hover:text-accent" onClick={() => setNaming(false)}>
                  Cancel
                </button>
              </form>
            ) : (
              <button type="button" className="text-[13px] font-semibold text-accent hover:underline" onClick={() => setNaming(true)}>
                Save this view
              </button>
            )}
          </div>
        )}
      </div>

      {/* Averages of the ratings picked, across the responses shown. */}
      {shownQuestions.some(([q]) => isRating(q)) && shown.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-3">
          {shownQuestions
            .filter(([q]) => isRating(q))
            .map(([q, label]) => {
              const values = shown.map((r) => r[q as keyof typeof RATINGS]).filter((v): v is number => v !== null);
              return (
                <div key={q} className="card px-4 py-2.5">
                  <p className="text-[20px] font-semibold tabular-nums">
                    {values.length ? (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1) : "–"}
                    <span className="text-[13px] font-normal text-muted"> / {RATINGS[q as keyof typeof RATINGS]}</span>
                  </p>
                  <p className="text-[12.5px] text-text-secondary">
                    {short(label)} · {values.length} {values.length === 1 ? "response" : "responses"}
                  </p>
                </div>
              );
            })}
        </div>
      )}

      <p className="mt-4 text-[13px] text-muted">
        {shown.length} {shown.length === 1 ? "response" : "responses"}
      </p>
      <ul className="mt-2 space-y-2.5">
        {shown.map((r) => {
          const lines = shownQuestions.map(([q, label]) => [label, answer(r, q)] as const).filter(([, a]) => a);
          return (
            <li key={r.id} className="card px-5 py-4">
              <p className="text-[12px] font-semibold tracking-[0.1em] text-muted uppercase">
                {r.week !== null ? `Week ${r.week}` : "No week"}
                {r.name && <span className="normal-case tracking-normal"> · {r.name}</span>}
              </p>
              {lines.length === 0 && <p className="mt-2 text-[14px] text-muted">No answers to these questions.</p>}
              {lines.map(([label, a]) => (
                <div key={label} className="mt-2">
                  <p className="text-[13px] font-semibold">{label}</p>
                  <p className="mt-0.5 text-[14.5px] leading-relaxed whitespace-pre-wrap">{a}</p>
                </div>
              ))}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`border px-2.5 py-1 text-[12.5px] font-semibold ${on ? "border-accent bg-accent text-white" : "border-line text-text-secondary hover:border-accent hover:text-accent"}`}
    >
      {children}
    </button>
  );
}

// Long questions shortened for the filter buttons.
const SHORT: Record<string, string> = {
  "What could your facilitator have done better?": "Facilitator could do better",
  "Is there anything your facilitator did that worked really well?": "Facilitator did well",
  "What was done not so well?": "Not so well",
  "Which topic do you think you currently have a poor understanding of, if any?": "Poorly understood topic",
  "Which topic do you think you grasped well?": "Grasped well",
  "Are there any concepts that were mentioned that you'd like to dive deeper into or understand better?": "Dive deeper",
};
const short = (label: string) => SHORT[label] ?? label;

const sameSet = <T,>(a: T[], b: T[]) => a.length === b.length && a.every((x) => b.includes(x));
