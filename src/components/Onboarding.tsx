"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { send } from "@/lib/client";
import { SURVEY0_CARE } from "@/lib/schema";
import Sheet from "./Sheet";

// A short checklist at the top of a new fellow's page. It folds away when
// asked, and disappears once everything on it is done.
export default function Onboarding({
  discord,
  survey0Done,
  readings,
}: {
  discord: string;
  survey0Done: boolean;
  readings: { ids: string[]; done: string[] };
}) {
  const router = useRouter();
  const [savedDiscord, setSavedDiscord] = useState(discord);
  const [value, setValue] = useState(discord);
  const [surveyDone, setSurveyDone] = useState(survey0Done);
  const [surveyOpen, setSurveyOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(true);
  const [doneIds, setDoneIds] = useState(() => new Set(readings.done));

  useEffect(() => {
    const onChange = (e: Event) => {
      const { id, done } = (e as CustomEvent<{ id: string; done: boolean }>).detail;
      setDoneIds((prev) => {
        if (prev.has(id) === done) return prev;
        const next = new Set(prev);
        if (done) next.add(id);
        else next.delete(id);
        return next;
      });
    };
    window.addEventListener("reading-done", onChange);
    return () => window.removeEventListener("reading-done", onChange);
  }, []);

  useEffect(() => {
    try {
      if (localStorage.getItem("portal:onboarding") === "closed") setOpen(false);
    } catch {}
  }, []);
  const toggle = () => {
    setOpen((o) => {
      try {
        localStorage.setItem("portal:onboarding", o ? "closed" : "open");
      } catch {}
      return !o;
    });
  };

  const readingCount = readings.ids.filter((id) => doneIds.has(id)).length;
  const readingsDone = readings.ids.length > 0 && readingCount >= readings.ids.length;
  const done = [surveyDone, !!savedDiscord, readingsDone].filter(Boolean).length;
  if (done === 3) return null;

  async function saveDiscord(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const result = await send("POST", "/api/onboarding", { kind: "discord", discord: value });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setSavedDiscord(value.trim().replace(/^@/, ""));
    router.refresh();
  }

  return (
    <section className="card mb-5 px-5 py-4">
      <button type="button" onClick={toggle} aria-expanded={open} className="flex w-full items-center justify-between gap-3 text-left">
        <span className="text-[15px] font-semibold">Get started</span>
        <span className="flex items-center gap-2 text-[13px] text-muted">
          {done} of 3 done
          <svg width="12" height="8" viewBox="0 0 12 8" aria-hidden className={open ? "rotate-180" : ""}>
            <path d="M1 1l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </span>
      </button>
      {open && (
        <ul className="mt-4 space-y-3">
          <Todo done={surveyDone} title="Fill out survey 0">
            {!surveyDone && (
              <button type="button" className="btn btn-primary px-3 py-1.5 text-[13px]" onClick={() => setSurveyOpen(true)}>
                Start
              </button>
            )}
          </Todo>
          <Todo done={!!savedDiscord} title="Add your Discord ID" detail={savedDiscord}>
            {!savedDiscord && (
              <form onSubmit={saveDiscord} className="flex gap-2">
                <input
                  className="field w-[180px] px-3 py-1.5"
                  aria-label="Discord ID"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                />
                <button type="submit" className="btn btn-primary px-3 py-1.5 text-[13px]" disabled={busy || !value.trim()}>
                  {busy ? "Saving…" : "Submit"}
                </button>
              </form>
            )}
          </Todo>
          <Todo done={readingsDone} title="Complete week 1 readings" detail={readings.ids.length ? `${readingCount} of ${readings.ids.length}` : ""}>
            {!readingsDone && (
              <Link href="/?week=1" scroll={false} className="btn btn-secondary px-3 py-1.5 text-[13px]">
                Go to week 1
              </Link>
            )}
          </Todo>
        </ul>
      )}
      {error && <p className="mt-3 text-[13px] text-danger">{error}</p>}

      <Sheet open={surveyOpen} onClose={() => setSurveyOpen(false)} title="Survey 0">
        <Survey0
          onDone={() => {
            setSurveyDone(true);
            setSurveyOpen(false);
            router.refresh();
          }}
        />
      </Sheet>
    </section>
  );
}

function Todo({ done, title, detail, children }: { done: boolean; title: string; detail?: string; children?: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-start gap-3">
        <span
          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${done ? "bg-live text-white" : "border-[1.5px] border-black/20"}`}
          aria-label={done ? "Done" : "To do"}
          role="img"
        >
          {done && (
            <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden>
              <path d="M2 6.5l2.5 2.5L10 3.5" fill="none" stroke="currentColor" strokeWidth="2.2" />
            </svg>
          )}
        </span>
        <div>
          <p className={`text-[14.5px] font-semibold ${done ? "text-muted line-through decoration-black/20" : ""}`}>{title}</p>
          {detail && <p className="text-[13px] text-muted">{detail}</p>}
        </div>
      </div>
      {children}
    </li>
  );
}

function Survey0({ onDone }: { onDone: () => void }) {
  const [care, setCare] = useState("");
  const [career, setCareer] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const result = await send("POST", "/api/onboarding", { kind: "survey0", care, career });
    setBusy(false);
    if (result.ok) onDone();
    else setError(result.error);
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <fieldset>
        <legend className="text-sm font-semibold">How much do you care about AGI going well?</legend>
        <div className="mt-2 space-y-1.5">
          {SURVEY0_CARE.map((c) => (
            <button
              key={c.value}
              type="button"
              aria-pressed={care === c.value}
              onClick={() => setCare(c.value)}
              className={`block w-full border px-3.5 py-2.5 text-left text-[14px] ${care === c.value ? "border-accent bg-accent text-white" : "border-line hover:border-accent"}`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-sm font-semibold">How likely are you to pursue a career in AI safety?</legend>
        <div className="mt-2 flex flex-wrap gap-1">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={career === n}
              onClick={() => setCareer(n)}
              className={`h-9 w-9 border text-[14px] font-semibold tabular-nums ${career === n ? "border-accent bg-accent text-white" : "border-line text-text-secondary hover:border-accent"}`}
            >
              {n}
            </button>
          ))}
        </div>
      </fieldset>
      {error && <p className="text-sm text-danger">{error}</p>}
      <button type="submit" className="btn btn-primary" disabled={busy || !care || career === null}>
        {busy ? "Sending…" : "Send"}
      </button>
    </form>
  );
}
