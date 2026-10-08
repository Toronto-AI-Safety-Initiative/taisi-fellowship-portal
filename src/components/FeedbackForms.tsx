"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { send } from "@/lib/client";
import { FACILITATOR_PREP_TIMES, FELLOW_PREP_TIMES } from "@/lib/schema";
import Chips, { Star } from "./Chips";
import Menu from "./Menu";
import FacilitatorAway, { type AwayCohort, type AwayRequest } from "./FacilitatorAway";
import CohortChange, { type CohortOption, type CohortRequest } from "./CohortChange";
import SessionSwitch, { type MyRequest, type SwitchWeek } from "./SessionSwitch";
import Sheet from "./Sheet";

type Kind = "session" | "anonymous" | "report" | "switch" | "cohort" | "away";

// The top bar's form button, and the More menu beside it (the handbook for
// facilitators, anonymous feedback, sign out). Each form writes one row to
// its table in Airtable, unless an admin has pointed the button at an
// outside form on the Links tab, in which case it opens that. The main
// button carries a check once this week's form has been sent.
export type ButtonLinks = { session: string; anonymous: string; report: string };

export default function FeedbackButtons({
  role,
  cohortId,
  week,
  weeks,
  links,
  sent,
  cohorts = [],
  handbook = false,
  switcher,
  cohortChange,
  away,
}: {
  // Facilitators: their upcoming sessions, for "Can't make a session".
  away?: { cohorts: AwayCohort[]; facilitators: { id: string; name: string }[]; requests: AwayRequest[] };
  // Fellows: the other cohorts, for "Change cohort".
  cohortChange?: { current: string; options: CohortOption[]; request: CohortRequest; capacity: number };
  // Fellows: their upcoming sessions, for "Miss or switch a session".
  switcher?: { weeks: SwitchWeek[]; requests: MyRequest[]; capacity: number };
  // A facilitator's cohorts, so the session report can say which one, and
  // each cohort's fellows, to highlight.
  cohorts?: { id: string; label: string; fellows?: { id: string; name: string }[] }[];
  role: "fellow" | "facilitator";
  cohortId: string | null;
  week: number;
  weeks: number[];
  links: ButtonLinks;
  sent: boolean;
  handbook?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<Kind | null>(null);
  const [justSent, setJustSent] = useState(false);
  const close = () => setOpen(null);
  const onSent = () => {
    setJustSent(true);
    router.refresh();
  };
  const check = sent || justSent;
  const main: Kind = role === "fellow" ? "session" : "report";
  const label = role === "fellow" ? "Session feedback" : "Session report";

  const content = (
    <>
      {check && (
        <svg width="13" height="13" viewBox="0 0 12 12" aria-hidden>
          <path d="M2 6.5l2.5 2.5L10 3.5" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      )}
      {label}
    </>
  );
  const cls = "btn btn-primary px-3 py-1.5 text-[13px]";

  return (
    <>
      {links[main] ? (
        <a href={links[main]} target="_blank" rel="noopener noreferrer" className={cls}>
          {content}
        </a>
      ) : (
        <button type="button" className={cls} title={check ? `Sent for week ${week}` : undefined} onClick={() => setOpen(main)} disabled={!cohortId}>
          {content}
        </button>
      )}
      <Menu
        items={[
          ...(switcher ? [{ label: "Miss or switch a session", onSelect: () => setOpen("switch") }] : []),
          ...(cohortChange ? [{ label: "Change cohort", onSelect: () => setOpen("cohort") }] : []),
          ...(away ? [{ label: "Can't make a session", onSelect: () => setOpen("away") }] : []),
          ...(handbook ? [{ label: "Facilitation handbook", href: "/handbook" }] : []),
          links.anonymous
            ? { label: "Anonymous feedback", href: links.anonymous, external: true }
            : { label: "Anonymous feedback", onSelect: () => setOpen("anonymous") },
        ]}
      />

      <Sheet panel open={open === "session"} onClose={close} title="Session feedback">
        <SessionForm key={`session:${cohortId}:${week}`} cohortId={cohortId} week={week} weeks={weeks} onSent={onSent} />
      </Sheet>
      {switcher && (
        <Sheet panel open={open === "switch"} onClose={close} title="Miss or switch a session">
          <SessionSwitch {...switcher} />
        </Sheet>
      )}
      {away && (
        <Sheet panel open={open === "away"} onClose={close} title="Can't make a session">
          <FacilitatorAway {...away} />
        </Sheet>
      )}
      {cohortChange && (
        <Sheet panel open={open === "cohort"} onClose={close} title="Change cohort">
          <CohortChange {...cohortChange} />
        </Sheet>
      )}
      <Sheet panel open={open === "anonymous"} onClose={close} title="Anonymous feedback">
        <AnonymousForm />
      </Sheet>
      <Sheet panel open={open === "report"} onClose={close} title="Session report">
        <ReportForm key={`report:${cohortId}:${week}`} cohortId={cohortId} cohorts={cohorts} week={week} weeks={weeks} onSent={onSent} />
      </Sheet>
    </>
  );
}

// A form's answers, kept in this browser before and after they're sent, so
// closing the form or reloading the page loses nothing. Once sent, `edit`
// is the token for changing that response; sending again updates it.
// Starting over clears the answers, and the next send is a new response.
function useFeedbackForm<T extends object>(key: string, initial: T, kind: Kind, onSent?: () => void) {
  const storageKey = `portal:draft:${key}`;
  const [state, setState] = useState<{ answers: T; edit: string; sentAs: string }>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
      if (saved && typeof saved === "object") {
        // Older drafts were the answers alone.
        if ("answers" in saved) return { answers: { ...initial, ...saved.answers }, edit: saved.edit ?? "", sentAs: saved.sentAs ?? "" };
        return { answers: { ...initial, ...saved }, edit: "", sentAs: "" };
      }
    } catch {}
    return { answers: initial, edit: "", sentAs: "" };
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const serialized = JSON.stringify(state.answers);
  const blank = serialized === JSON.stringify(initial);

  useEffect(() => {
    try {
      if (blank && !state.edit) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {}
  }, [storageKey, state, blank]);

  const set = <K extends keyof T>(k: K, v: T[K]) => {
    setNotice("");
    setState((s) => ({ ...s, answers: { ...s.answers, [k]: v } }));
  };

  async function submit(extra: Record<string, unknown> = {}) {
    setBusy(true);
    setError("");
    const result = await send<{ edit?: string }>("POST", "/api/feedback", { kind, ...state.answers, ...extra, edit: state.edit || undefined });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setNotice(state.edit ? "Your response is updated." : "Sent. You can come back to change your answers and update it.");
    setState((s) => ({ ...s, edit: result.data.edit ?? s.edit, sentAs: serialized }));
    // Lets the week's to-do list check off the session feedback at once.
    const week = (state.answers as { week?: unknown }).week;
    if (kind === "session" && typeof week === "number") window.dispatchEvent(new CustomEvent("feedback-sent", { detail: { week } }));
    onSent?.();
  }

  const startOver = () => {
    setNotice("");
    setError("");
    setState({ answers: initial, edit: "", sentAs: "" });
  };

  return {
    f: state.answers,
    set,
    submit,
    footer: (disabled: boolean) => (
      <Footer
        busy={busy}
        error={error}
        notice={notice}
        sent={!!state.edit}
        unchanged={!!state.edit && serialized === state.sentAs}
        disabled={disabled}
        canStartOver={!blank || !!state.edit}
        onStartOver={startOver}
      />
    ),
  };
}

type FormProps = { cohortId: string | null; week: number; weeks: number[]; onSent: () => void };

function SessionForm({ cohortId, week, weeks, onSent }: FormProps) {
  const { f, set, submit, footer } = useFeedbackForm(
    `session:${cohortId}:${week}`,
    {
      week,
      overall: null as number | null,
      facilitation: null as number | null,
      facilitatorBetter: "",
      facilitatorWell: "",
      food: null as number | null,
      prepTime: "",
      workedWell: "",
      notSoWell: "",
      suggestions: "",
      comments: "",
      poorTopic: "",
      grasped: "",
      diveDeeper: "",
      includeName: false,
    },
    "session",
    onSent,
  );

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit({ cohort: cohortId });
      }}
    >
      <label className="flex items-start gap-2.5 rounded-xl bg-paper px-4 py-3 text-[14px]">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-accent" checked={f.includeName} onChange={(e) => set("includeName", e.target.checked)} />
        <span>
          <span className="font-semibold">Include my name</span>
          <span className="block text-[13px] text-muted">Your facilitator and the organizers read these answers. Leave this unticked to stay anonymous.</span>
        </span>
      </label>
      <WeekSelect value={f.week} weeks={weeks} onChange={(v) => set("week", v)} help="The session this feedback is about." />
      <Scale label="Overall session rating" help="1 is poor, 10 is excellent." max={10} value={f.overall} onChange={(v) => set("overall", v)} required />
      <Scale
        label="Facilitation rating"
        help="How well your facilitator ran the session. 1 is poor, 10 is excellent."
        max={10}
        value={f.facilitation}
        onChange={(v) => set("facilitation", v)}
        required
      />
      <Text
        label="What could your facilitator have done better?"
        help="For example the pacing, the questions asked, or how the discussion was run."
        value={f.facilitatorBetter}
        onChange={(v) => set("facilitatorBetter", v)}
        required
      />
      <Text
        label="Is there anything your facilitator did that worked really well?"
        help="Something they should keep doing."
        value={f.facilitatorWell}
        onChange={(v) => set("facilitatorWell", v)}
        required
      />
      <Select
        label="Preparation time"
        help="Time you spent on this week's readings before the session."
        options={FELLOW_PREP_TIMES}
        value={f.prepTime}
        onChange={(v) => set("prepTime", v)}
        required
      />
      <h3 className="border-t border-line pt-5 text-[12px] font-semibold tracking-[0.1em] text-muted uppercase">Optional</h3>
      <Scale label="Food" help="1 is poor, 5 is great." max={5} value={f.food} onChange={(v) => set("food", v)} />
      <Text label="What worked well" help="About the session as a whole: the readings, activities and discussion." value={f.workedWell} onChange={(v) => set("workedWell", v)} />
      <Text label="What was done not so well?" help="Anything that dragged, confused you or felt off." value={f.notSoWell} onChange={(v) => set("notSoWell", v)} />
      <Text label="Improvement suggestions" help="Changes you'd make to future sessions." value={f.suggestions} onChange={(v) => set("suggestions", v)} />
      <Text
        label="Which topic do you think you currently have a poor understanding of, if any?"
        help="This helps your facilitator know what to go over again."
        value={f.poorTopic}
        onChange={(v) => set("poorTopic", v)}
      />
      <Text label="Which topic do you think you grasped well?" help="A topic you could explain to someone else." value={f.grasped} onChange={(v) => set("grasped", v)} />
      <Text
        label="Are there any concepts that were mentioned that you'd like to dive deeper into or understand better?"
        help="Ideas or terms from the session you'd like to explore further."
        value={f.diveDeeper}
        onChange={(v) => set("diveDeeper", v)}
      />
      <Text label="Additional comments" help="Anything else you'd like your facilitator or the organizers to know." value={f.comments} onChange={(v) => set("comments", v)} />
      {footer(f.overall === null || f.facilitation === null || !f.facilitatorBetter.trim() || !f.facilitatorWell.trim() || !f.prepTime)}
    </form>
  );
}

function AnonymousForm() {
  const { f, set, submit, footer } = useFeedbackForm("anonymous", { message: "" }, "anonymous");
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <Text
        label="Feedback"
        required
        help="About anything in the fellowship. Only the organizers read it, and nothing about you is saved with it."
        rows={6}
        value={f.message}
        onChange={(v) => set("message", v)}
      />
      {footer(!f.message.trim())}
    </form>
  );
}

function ReportForm({ cohortId, cohorts, week, weeks, onSent }: FormProps & { cohorts: { id: string; label: string; fellows?: { id: string; name: string }[] }[] }) {
  const { f, set, submit, footer } = useFeedbackForm(
    `report:${cohortId}:${week}`,
    {
      cohort: cohortId ?? "",
      week,
      overall: null as number | null,
      food: null as number | null,
      prepTime: "",
      comments: "",
      guide: "",
      support: "",
      anythingElse: "",
      highlights: [] as { id: string; note: string }[],
    },
    "report",
    onSent,
  );

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit({ cohort: f.cohort || cohortId });
      }}
    >
      {cohorts.length > 1 && (
        <div>
          <Chips required label="Cohort" options={cohorts.map((c) => c.id)} value={f.cohort} onChange={(v) => set("cohort", v)} format={(id) => cohorts.find((c) => c.id === id)?.label ?? ""} />
          <Help text="The cohort whose session this is about." />
        </div>
      )}
      <WeekSelect value={f.week} weeks={weeks} onChange={(v) => set("week", v)} help="The session this report is about." />
      <Scale label="Overall session rating" help="How the session went from your side. 1 is poor, 10 is excellent." max={10} value={f.overall} onChange={(v) => set("overall", v)} required />
      <Scale label="Food" help="1 is poor, 5 is great." max={5} value={f.food} onChange={(v) => set("food", v)} required />
      <Select label="Preparation time" help="Time you spent preparing for this session." options={FACILITATOR_PREP_TIMES} value={f.prepTime} onChange={(v) => set("prepTime", v)} />
      <Text label="Comments" help="How the session went: what worked and what didn't." value={f.comments} onChange={(v) => set("comments", v)} />
      <Text label="Activity guide" help="Was this week's facilitator guide useful? What would you change in it?" value={f.guide} onChange={(v) => set("guide", v)} />
      <Text
        label="How supported do you feel with facilitation? Are all logistics being taken care of? How could TAISI help more?"
        value={f.support}
        onChange={(v) => set("support", v)}
      />
      <Highlights
        people={cohorts.find((c) => c.id === (f.cohort || cohortId))?.fellows ?? []}
        value={f.highlights}
        onChange={(v) => set("highlights", v)}
      />
      <Text label="Anything else you'd like to share?" help="Anything not covered above." value={f.anythingElse} onChange={(v) => set("anythingElse", v)} />
      {footer(f.overall === null || f.food === null)}
    </form>
  );
}

// Fellows the facilitator wants to flag: search a name, pick a suggestion,
// and optionally say something about each person.
function Highlights({
  people,
  value,
  onChange,
}: {
  people: { id: string; name: string }[];
  value: { id: string; note: string }[];
  onChange: (v: { id: string; note: string }[]) => void;
}) {
  const [query, setQuery] = useState("");
  if (!people.length) return null;
  const q = query.trim().toLowerCase();
  const matches = q ? people.filter((p) => !value.some((v) => v.id === p.id) && p.name.toLowerCase().includes(q)).slice(0, 6) : [];
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "Someone";
  return (
    <div>
      <p className="text-sm font-semibold">Anyone who did especially well, or we should talk to?</p>
      <Help text="One of the best ways you can help TAISI is by identifying strong fellows that TAISI execs can reach out to, to build a warm relationship and keep in touch with. Did anyone do particularly well in today's conversation? Are you excited about this person pursuing AI safety full time?" />
      {value.length > 0 && (
        <ul className="mt-2 space-y-2">
          {value.map((h) => (
            <li key={h.id} className="rounded-xl bg-paper px-3 py-2">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[14px] font-semibold">{nameOf(h.id)}</span>
                <button type="button" className="text-[12.5px] font-semibold text-muted hover:text-danger" onClick={() => onChange(value.filter((v) => v.id !== h.id))}>
                  Remove
                </button>
              </div>
              <input
                className="field mt-1.5 px-3 py-1.5 text-[13.5px]"
                aria-label={`Something about ${nameOf(h.id)}`}
                placeholder="Anything specific about them? (optional)"
                value={h.note}
                onChange={(e) => onChange(value.map((v) => (v.id === h.id ? { ...v, note: e.target.value } : v)))}
              />
            </li>
          ))}
        </ul>
      )}
      <input className="field mt-2" type="search" placeholder="Search a fellow's name" aria-label="Search a fellow to highlight" value={query} onChange={(e) => setQuery(e.target.value)} />
      {matches.length > 0 && (
        <ul className="card mt-1.5 p-1.5">
          {matches.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className="w-full rounded-lg px-3 py-1.5 text-left text-[14px] hover:bg-paper"
                onClick={() => {
                  onChange([...value, { id: p.id, note: "" }]);
                  setQuery("");
                }}
              >
                {p.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      {q && matches.length === 0 && <p className="mt-1.5 text-[13px] text-muted">No one in this cohort matches.</p>}
    </div>
  );
}

function Help({ text }: { text?: string }) {
  return text ? <span className="mt-0.5 block text-[13px] font-normal text-muted">{text}</span> : null;
}

function WeekSelect({ value, weeks, onChange, help }: { value: number; weeks: number[]; onChange: (v: number) => void; help?: string }) {
  return (
    <div>
      <Chips required label="Week" options={weeks} value={value} onChange={onChange} format={(w) => `Week ${w}`} />
      <Help text={help} />
    </div>
  );
}

function Scale({
  label,
  help,
  max,
  value,
  onChange,
  required,
}: {
  label: string;
  help?: string;
  max: number;
  value: number | null;
  onChange: (v: number | null) => void;
  required?: boolean;
}) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">
        {label}
        {required && <Star />}
        <Help text={help} />
      </legend>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={value === n}
            onClick={() => onChange(value === n && !required ? null : n)}
            className={`h-9 w-9 border text-[14px] font-semibold tabular-nums ${value === n ? "border-accent bg-accent text-white" : "border-line text-text-secondary hover:border-accent hover:text-accent"}`}
          >
            {n}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Select({
  label,
  help,
  options,
  value,
  onChange,
  required = false,
}: {
  label: string;
  help?: string;
  options: string[];
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
}) {
  return (
    <div>
      <Chips label={label} options={options} value={value} onChange={onChange} required={required} />
      <Help text={help} />
    </div>
  );
}

function Text({
  label,
  help,
  value,
  onChange,
  rows = 3,
  required = false,
}: {
  label: string;
  help?: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  required?: boolean;
}) {
  return (
    <label className="block">
      <span className="text-sm font-semibold">
        {label}
        {required && <Star />}
      </span>
      <Help text={help} />
      <textarea className="field mt-1.5" rows={rows} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

// Send (or Update, once sent), and Start over, which asks first.
function Footer({
  busy,
  error,
  notice,
  sent,
  unchanged,
  disabled,
  canStartOver,
  onStartOver,
}: {
  busy: boolean;
  error: string;
  notice: string;
  sent: boolean;
  unchanged: boolean;
  disabled: boolean;
  canStartOver: boolean;
  onStartOver: () => void;
}) {
  const [asking, setAsking] = useState(false);
  return (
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
      {asking ? (
        <div className="rounded-xl bg-paper px-4 py-3">
          <p className="text-[14px] font-semibold">{sent ? "Start a new response?" : "Clear all your answers?"}</p>
          <p className="mt-0.5 text-[13px] text-text-secondary">
            {sent ? "The response you sent stays as it is. This form clears, and sending it adds a new response." : "Everything you've filled in here will be cleared."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-primary px-4 py-2 text-[14px]"
              onClick={() => {
                setAsking(false);
                onStartOver();
              }}
            >
              {sent ? "Start a new response" : "Clear answers"}
            </button>
            <button type="button" className="btn btn-secondary px-4 py-2 text-[14px]" onClick={() => setAsking(false)}>
              Keep my answers
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-primary" disabled={busy || disabled || unchanged}>
            {busy ? "Sending…" : sent ? "Update response" : "Send"}
          </button>
          {canStartOver && (
            <button type="button" className="px-2 py-1.5 text-[13.5px] font-semibold text-muted hover:text-accent" onClick={() => setAsking(true)}>
              Start over
            </button>
          )}
          {sent && unchanged && !notice && <span className="text-[13px] text-muted">Sent. Change an answer to update it.</span>}
        </div>
      )}
    </div>
  );
}
