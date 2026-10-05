"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { send } from "@/lib/client";
import { FACILITATOR_PREP_TIMES, FELLOW_PREP_TIMES } from "@/lib/schema";
import Chips from "./Chips";
import Sheet from "./Sheet";

type Kind = "session" | "anonymous" | "report";

// The buttons in the top bar and the forms they open. Each form writes one
// row to its table in Airtable, unless an admin has pointed the button at an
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
}: {
  // A facilitator's cohorts, so the session report can say which one.
  cohorts?: { id: string; label: string }[];
  role: "fellow" | "facilitator";
  cohortId: string | null;
  week: number;
  weeks: number[];
  links: ButtonLinks;
  sent: boolean;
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

  const button = (kind: Kind, label: string, style: string, checked = false) => {
    const content = (
      <>
        {checked && (
          <svg width="13" height="13" viewBox="0 0 12 12" aria-hidden>
            <path d="M2 6.5l2.5 2.5L10 3.5" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
        )}
        {label}
      </>
    );
    const cls = `btn ${style} px-3 py-1.5 text-[13px]`;
    const title = checked ? `Sent for week ${week}` : undefined;
    return links[kind] ? (
      <a href={links[kind]} target="_blank" rel="noopener noreferrer" className={cls}>
        {content}
      </a>
    ) : (
      <button type="button" className={cls} title={title} onClick={() => setOpen(kind)} disabled={kind !== "anonymous" && !cohortId}>
        {content}
      </button>
    );
  };

  return (
    <>
      {role === "fellow" ? (
        <>
          {button("anonymous", "Anonymous feedback", "btn-secondary")}
          {button("session", "Session feedback", "btn-primary", check)}
        </>
      ) : (
        <>
          {button("anonymous", "Anonymous feedback", "btn-secondary")}
          {button("report", "Session report", "btn-primary", check)}
        </>
      )}

      <Sheet panel open={open === "session"} onClose={close} title="Session feedback">
        <SessionForm cohortId={cohortId} week={week} weeks={weeks} onDone={close} onSent={onSent} />
      </Sheet>
      <Sheet
        panel
        open={open === "anonymous"}
        onClose={close}
        title="Anonymous feedback"
      >
        <AnonymousForm onDone={close} />
      </Sheet>
      <Sheet panel open={open === "report"} onClose={close} title="Session report">
        <ReportForm cohortId={cohortId} cohorts={cohorts} week={week} weeks={weeks} onDone={close} onSent={onSent} />
      </Sheet>
    </>
  );
}

// Answers so far, kept in this browser until they're sent, so closing the
// form or reloading the page doesn't lose them.
function useDraft<T>(key: string, initial: T) {
  const storageKey = `portal:draft:${key}`;
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) return typeof initial === "object" ? { ...initial, ...JSON.parse(saved) } : JSON.parse(saved);
    } catch {}
    return initial;
  });
  const changed = JSON.stringify(value) !== JSON.stringify(initial);
  useEffect(() => {
    try {
      if (changed) localStorage.setItem(storageKey, JSON.stringify(value));
      else localStorage.removeItem(storageKey);
    } catch {}
  }, [storageKey, value, changed]);
  const clear = () => {
    try {
      localStorage.removeItem(storageKey);
    } catch {}
  };
  return [value, setValue, clear] as const;
}

function useSubmit(onDone: () => void, onSent?: () => void, onOk?: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  async function submit(body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    const result = await send("POST", "/api/feedback", body);
    setBusy(false);
    if (result.ok) {
      onOk?.();
      setDone(true);
      onSent?.();
    } else setError(result.error);
  }
  const thanks = (
    <div>
      <p className="text-[15px]">Thanks, that's been sent.</p>
      <button type="button" className="btn btn-secondary mt-5" onClick={onDone}>
        Close
      </button>
    </div>
  );
  return { busy, error, done, submit, thanks };
}

type FormProps = { cohortId: string | null; week: number; weeks: number[]; onDone: () => void; onSent: () => void };

function SessionForm({ cohortId, week, weeks, onDone, onSent }: FormProps) {
  const [f, setF, clear] = useDraft(`session:${cohortId}:${week}`, {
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
  });
  const { busy, error, done, submit, thanks } = useSubmit(onDone, onSent, clear);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  if (done) return thanks;

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit({ kind: "session", cohort: cohortId, ...f });
      }}
    >
      <label className="flex items-start gap-2.5 rounded-xl bg-paper px-4 py-3 text-[14px]">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-accent" checked={f.includeName} onChange={(e) => set("includeName", e.target.checked)} />
        <span>
          <span className="font-semibold">Include my name</span>
          <span className="block text-[13px] text-muted">Leave this if you'd like to stay anonymous.</span>
        </span>
      </label>
      <WeekSelect value={f.week} weeks={weeks} onChange={(v) => set("week", v)} />
      <Scale label="Overall session rating" max={10} value={f.overall} onChange={(v) => set("overall", v)} required />
      <Scale label="Facilitation rating" max={10} value={f.facilitation} onChange={(v) => set("facilitation", v)} required />
      <Text label="What could your facilitator have done better?" value={f.facilitatorBetter} onChange={(v) => set("facilitatorBetter", v)} />
      <Text label="Is there anything your facilitator did that worked really well?" value={f.facilitatorWell} onChange={(v) => set("facilitatorWell", v)} />
      <Scale label="Food" max={5} value={f.food} onChange={(v) => set("food", v)} required />
      <Select label="Preparation time" options={FELLOW_PREP_TIMES} value={f.prepTime} onChange={(v) => set("prepTime", v)} />
      <Text label="What worked well" value={f.workedWell} onChange={(v) => set("workedWell", v)} />
      <Text label="What was done not so well?" value={f.notSoWell} onChange={(v) => set("notSoWell", v)} />
      <Text label="Improvement suggestions" value={f.suggestions} onChange={(v) => set("suggestions", v)} />
      <Text label="Which topic do you think you currently have a poor understanding of, if any?" value={f.poorTopic} onChange={(v) => set("poorTopic", v)} />
      <Text label="Which topic do you think you grasped well?" value={f.grasped} onChange={(v) => set("grasped", v)} />
      <Text
        label="Are there any concepts that were mentioned that you'd like to dive deeper into or understand better?"
        value={f.diveDeeper}
        onChange={(v) => set("diveDeeper", v)}
      />
      <Text label="Additional comments" value={f.comments} onChange={(v) => set("comments", v)} />
      <Footer busy={busy} error={error} disabled={f.overall === null || f.facilitation === null || f.food === null} />
    </form>
  );
}

function AnonymousForm({ onDone }: { onDone: () => void }) {
  const [message, setMessage, clear] = useDraft("anonymous", "");
  const { busy, error, done, submit, thanks } = useSubmit(onDone, undefined, clear);
  if (done) return thanks;
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit({ kind: "anonymous", message });
      }}
    >
      <Text label="Feedback" rows={6} value={message} onChange={setMessage} />
      <Footer busy={busy} error={error} disabled={!message.trim()} />
    </form>
  );
}

function ReportForm({ cohortId, cohorts, week, weeks, onDone, onSent }: FormProps & { cohorts: { id: string; label: string }[] }) {
  const [f, setF, clear] = useDraft(`report:${cohortId}:${week}`, {
    cohort: cohortId ?? "",
    week,
    overall: null as number | null,
    food: null as number | null,
    prepTime: "",
    comments: "",
    guide: "",
    support: "",
    anythingElse: "",
    poorTopic: "",
    grasped: "",
  });
  const { busy, error, done, submit, thanks } = useSubmit(onDone, onSent, clear);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  if (done) return thanks;

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit({ kind: "report", ...f, cohort: f.cohort || cohortId });
      }}
    >
      {cohorts.length > 1 && (
        <Chips label="Cohort" options={cohorts.map((c) => c.id)} value={f.cohort} onChange={(v) => set("cohort", v)} format={(id) => cohorts.find((c) => c.id === id)?.label ?? ""} />
      )}
      <WeekSelect value={f.week} weeks={weeks} onChange={(v) => set("week", v)} />
      <Scale label="Overall session rating" max={10} value={f.overall} onChange={(v) => set("overall", v)} required />
      <Scale label="Food" max={5} value={f.food} onChange={(v) => set("food", v)} required />
      <Select label="Preparation time" options={FACILITATOR_PREP_TIMES} value={f.prepTime} onChange={(v) => set("prepTime", v)} />
      <Text label="Comments" value={f.comments} onChange={(v) => set("comments", v)} />
      <Text label="Activity guide" value={f.guide} onChange={(v) => set("guide", v)} />
      <Text label="Support" value={f.support} onChange={(v) => set("support", v)} />
      <Text label="Which topic do you think you currently have a poor understanding of, if any?" value={f.poorTopic} onChange={(v) => set("poorTopic", v)} />
      <Text label="Which topic do you think you grasped well?" value={f.grasped} onChange={(v) => set("grasped", v)} />
      <Text label="Anything else you'd like to share?" value={f.anythingElse} onChange={(v) => set("anythingElse", v)} />
      <Footer busy={busy} error={error} disabled={f.overall === null || f.food === null} />
    </form>
  );
}

function WeekSelect({ value, weeks, onChange }: { value: number; weeks: number[]; onChange: (v: number) => void }) {
  return <Chips label="Week" options={weeks} value={value} onChange={onChange} format={(w) => `Week ${w}`} />;
}

function Scale({
  label,
  max,
  value,
  onChange,
  required,
}: {
  label: string;
  max: number;
  value: number | null;
  onChange: (v: number | null) => void;
  required?: boolean;
}) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">
        {label}
        {!required && <span className="ml-1.5 font-normal text-muted">optional</span>}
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

function Select({ label, options, value, onChange }: { label: string; options: string[]; value: string; onChange: (v: string) => void }) {
  return <Chips label={label} options={options} value={value} onChange={onChange} />;
}

function Text({ label, value, onChange, rows = 3 }: { label: string; value: string; onChange: (v: string) => void; rows?: number }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold">{label}</span>
      <textarea className="field mt-1.5" rows={rows} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function Footer({ busy, error, disabled }: { busy: boolean; error: string; disabled: boolean }) {
  return (
    <div className="pt-1">
      {error && (
        <p className="mb-3 text-sm text-danger" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary" disabled={busy || disabled}>
        {busy ? "Sending…" : "Send"}
      </button>
    </div>
  );
}
