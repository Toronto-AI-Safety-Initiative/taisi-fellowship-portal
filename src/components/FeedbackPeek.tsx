"use client";

import { useState } from "react";
import type { Answer } from "@/lib/feedbackQuestions";
import FormIcon from "./FormIcon";
import Sheet from "./Sheet";

// The green form icon on an attendance tile: pressing it opens what the
// fellow answered in that week's session feedback. `answers` is null when
// they sent it without their name, so it can't be shown. Inside another
// button (a Sessions tile) it's a span acting as a button, so the tile's own
// click and drag aren't triggered.
export default function FeedbackPeek({ name, week, answers, className = "", nested = false }: { name: string; week: number; answers: Answer[] | null; className?: string; nested?: boolean }) {
  const [open, setOpen] = useState(false);
  const show = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setOpen(true);
  };
  const label = `See ${name}'s week ${week} session feedback`;
  return (
    <>
      {nested ? (
        <span role="button" tabIndex={0} aria-label={label} title={label} onClick={show} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && show(e)} draggable={false} onDragStart={(e) => e.stopPropagation()} className={`cursor-pointer ${className}`}>
          <FormIcon />
        </span>
      ) : (
        <button type="button" aria-label={label} title={label} onClick={show} className={`cursor-pointer ${className}`}>
          <FormIcon />
        </button>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title={`${name}, week ${week}`} subtitle="Session feedback">
        {answers ? (
          <dl className="space-y-4">
            {answers.map(({ q, a }) => (
              <div key={q}>
                <dt className="text-[13px] font-semibold text-text-secondary">{q}</dt>
                <dd className="mt-0.5 text-[14.5px] whitespace-pre-wrap">{a}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-[14.5px] text-text-secondary">They sent it without their name, so their answers stay anonymous.</p>
        )}
      </Sheet>
    </>
  );
}
