"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import ConfirmForm from "@/app/confirm/ConfirmForm";
import type { ConfirmAnswers } from "@/lib/data";
import Sheet from "./Sheet";

// A short checklist at the top of a new fellow's page. It folds away when
// asked, and disappears once everything on it is done.
export default function Onboarding({
  confirmed,
  initial,
  editUntil,
  readings,
}: {
  confirmed: boolean;
  // Their earlier answers, or just their name and email.
  initial: Partial<ConfirmAnswers>;
  // While answers can still be changed, the last day, e.g. "Sunday,
  // September 27"; otherwise null.
  editUntil: string | null;
  readings: { ids: string[]; done: string[] };
}) {
  const router = useRouter();
  const [confirmDone, setConfirmDone] = useState(confirmed);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [answered, setAnswered] = useState(false);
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
  const done = [confirmDone, readingsDone].filter(Boolean).length;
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
            title="Fill out the confirmation form"
            detail={confirmDone && editUntil ? `You can edit your answers until ${editUntil}.` : ""}
          >
            {!confirmDone ? (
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
          <Todo done={readingsDone} title="Complete week 1 readings" detail={readings.ids.length ? `${readingCount} of ${readings.ids.length}` : ""}>
            {!readingsDone && (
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

export function Todo({ done, title, detail, children }: { done: boolean; title: string; detail?: string; children?: React.ReactNode }) {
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
