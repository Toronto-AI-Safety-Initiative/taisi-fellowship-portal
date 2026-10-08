"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import ConfirmForm from "@/app/confirm/ConfirmForm";
import type { ConfirmAnswers } from "@/lib/data";
import { send } from "@/lib/client";
import Sheet from "./Sheet";

// A short checklist at the top of a new fellow's page. It folds away when
// asked, and disappears once everything on it is done.
export default function Onboarding({
  confirmed,
  initial,
  editUntil,
  readings,
  ticked,
}: {
  confirmed: boolean;
  // Their earlier answers, or just their name and email.
  initial: Partial<ConfirmAnswers>;
  // While answers can still be changed, the last day, e.g. "Sunday,
  // September 27"; otherwise null.
  editUntil: string | null;
  readings: { ids: string[]; done: string[] };
  // To-dos they ticked off by hand.
  ticked: string[];
}) {
  const router = useRouter();
  const [confirmDone, setConfirmDone] = useState(confirmed);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [answered, setAnswered] = useState(false);
  const [open, setOpen] = useState(true);
  const [doneIds, setDoneIds] = useState(() => new Set(readings.done));
  const [confirmTicked, tickConfirm] = useTicked("confirm", ticked);
  const [readingsTicked, tickReadings] = useTicked("week1-readings", ticked);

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
  const done = [confirmDone || confirmTicked, readingsDone || readingsTicked].filter(Boolean).length;
  // Stays up while the confirmation can still be edited.
  if (done === 2 && !editUntil) return null;

  return (
    <section className="card mb-5 px-5 py-4">
      <button type="button" onClick={toggle} aria-expanded={open} className="flex w-full items-center justify-between gap-3 text-left">
        <span className="text-[15px] font-semibold">Get started</span>
        <span className="flex items-center gap-2 text-[13px] text-muted">
          {done} of 2 done
          <svg width="12" height="8" viewBox="0 0 12 8" aria-hidden className={open ? "rotate-180" : ""}>
            <path d="M1 1l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </span>
      </button>
      {open && (
        <ul className="mt-4 space-y-3">
          <Todo
            done={confirmDone}
            ticked={confirmTicked}
            onTick={tickConfirm}
            title="Fill out the confirmation form"
            detail={confirmDone && editUntil ? `You can edit your answers until ${editUntil}.` : ""}
          >
            {!confirmDone && !confirmTicked ? (
              <button type="button" className="btn btn-primary px-3 py-1.5 text-[13px]" onClick={() => setConfirmOpen(true)}>
                Start
              </button>
            ) : (
              editUntil && (
                <button type="button" className="btn btn-secondary px-3 py-1.5 text-[13px]" onClick={() => setConfirmOpen(true)}>
                  Edit answers
                </button>
              )
            )}
          </Todo>
          <Todo done={readingsDone} ticked={readingsTicked} onTick={tickReadings} title="Complete week 1 readings" detail={readings.ids.length ? `${readingCount} of ${readings.ids.length}` : ""}>
            {!readingsDone && !readingsTicked && (
              <Link href="/?week=1" scroll={false} className="btn btn-secondary px-3 py-1.5 text-[13px]">
                Go to week 1
              </Link>
            )}
          </Todo>
        </ul>
      )}

      <Sheet
        open={confirmOpen}
        onClose={() => {
          setConfirmOpen(false);
          setAnswered(false);
        }}
        guard={answered}
        title="Confirm your spot"
      >
        <ConfirmForm
          initial={initial}
          editing={confirmDone}
          onDirty={setAnswered}
          onDone={() => {
            setConfirmDone(true);
            setAnswered(false);
            setConfirmOpen(false);
            router.refresh();
          }}
        />
      </Sheet>
    </section>
  );
}

// A to-do the person ticks off themselves, saved to their Fellows row
// ("Ticked to-dos") so it's remembered wherever they sign in.
export function useTicked(id: string, ticked: string[]) {
  const [on, setOn] = useState(ticked.includes(id));
  const toggle = async () => {
    const next = !on;
    setOn(next);
    const result = await send("POST", "/api/todos", { id, ticked: next });
    if (!result.ok) setOn(!next);
  };
  return [on, toggle] as const;
}

// One line of a to-do list. `done` comes from what the person has actually
// done; `ticked` is them checking it off by hand, which they can undo.
export function Todo({
  done,
  ticked = false,
  onTick,
  title,
  detail,
  children,
}: {
  done: boolean;
  ticked?: boolean;
  onTick?: () => void;
  title: string;
  detail?: string;
  children?: React.ReactNode;
}) {
  const checked = done || ticked;
  const circle = `mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${checked ? "bg-live text-white" : "border-[1.5px] border-black/20"}`;
  const tick = checked && (
    <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden>
      <path d="M2 6.5l2.5 2.5L10 3.5" fill="none" stroke="currentColor" strokeWidth="2.2" />
    </svg>
  );
  return (
    <li className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-start gap-3">
        {onTick && !done ? (
          <button type="button" role="checkbox" aria-checked={checked} aria-label={title} onClick={onTick} className={`${circle} cursor-pointer hover:border-accent`}>
            {tick}
          </button>
        ) : (
          <span className={circle} aria-label={checked ? "Done" : "To do"} role="img">
            {tick}
          </span>
        )}
        <div>
          <p className={`text-[14.5px] font-semibold ${checked ? "text-muted line-through decoration-black/20" : ""}`}>{title}</p>
          {detail && <p className="text-[13px] text-muted">{detail}</p>}
        </div>
      </div>
      {children}
    </li>
  );
}

// The session feedback to-do for a week: checked once it's sent (straight
// away, from the form's "feedback-sent" event), or by hand.
export function FeedbackTodo({ week, sent, ticked: tickedIds }: { week: number; sent: boolean; ticked: string[] }) {
  const [justSent, setJustSent] = useState(false);
  const [ticked, tick] = useTicked(`feedback-${week}`, tickedIds);
  useEffect(() => {
    const onSent = (e: Event) => (e as CustomEvent<{ week: number }>).detail.week === week && setJustSent(true);
    window.addEventListener("feedback-sent", onSent);
    return () => window.removeEventListener("feedback-sent", onSent);
  }, [week]);
  return <Todo done={sent || justSent} ticked={ticked} onTick={tick} title="Fill out the session feedback at the end of your session" />;
}
