"use client";

import { useState } from "react";
import Chips from "@/components/Chips";
import type { FacilitatorReport, FinalSurveyRow, ReadingLogRow, SessionFeedback } from "@/lib/data";
import FinalSurveyResults from "./FinalSurveyResults";

type Named = { id: string; name: string };
type ReadingRef = { id: string; title: string; week: number };

// Everything sent in through the portal, filterable by cohort and week.
export default function AdminFeedback({
  session,
  reports,
  anonymous,
  logs,
  cohorts,
  readings,
  final,
}: {
  // End of fellowship feedback, one row per fellow.
  final: FinalSurveyRow[];
  session: SessionFeedback[];
  reports: FacilitatorReport[];
  anonymous: { id: string; date: string; message: string }[];
  logs: ReadingLogRow[];
  cohorts: Named[];
  readings: ReadingRef[];
}) {
  const [view, setView] = useState<"session" | "final" | "reports" | "readings" | "anonymous">("session");
  const [cohort, setCohort] = useState("");
  const [week, setWeek] = useState("");
  const cohortName = (id: string) => cohorts.find((c) => c.id === id)?.name ?? "No cohort";
  const keep = (r: { cohortId: string; week: string }) => (!cohort || r.cohortId === cohort) && (!week || r.week === `Week ${week}`);

  const tabs = [
    ["session", `From fellows (${session.length})`],
    ["final", `End of fellowship (${final.length})`],
    ["reports", `From facilitators (${reports.length})`],
    ["readings", `Readings (${logs.length})`],
    ["anonymous", `Anonymous (${anonymous.length})`],
  ] as const;

  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={view === key}
            onClick={() => setView(key)}
            className={`border px-3 py-1.5 text-[14px] font-semibold ${view === key ? "border-accent bg-accent text-white" : "border-line text-text-secondary hover:border-accent"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {(view === "session" || view === "reports") && (
        <div className="mt-4 space-y-2">
          <Chips size="sm" options={["", ...cohorts.map((c) => c.id)]} value={cohort} onChange={setCohort} format={(id) => (id ? cohortName(id) : "All cohorts")} />
          <Chips size="sm" options={["", "0", "1", "2", "3", "4", "5", "6"]} value={week} onChange={setWeek} format={(w) => (w ? `Week ${w}` : "All weeks")} />
        </div>
      )}

      <div className="mt-5">
        {view === "session" && (
          <Entries empty="No session feedback yet.">
            {session.filter(keep).map((r) => (
              <Entry
                key={r.id}
                heading={`${cohortName(r.cohortId)} · ${r.week}`}
                meta={`${when(r.date)}${r.name ? ` · ${r.name}` : ""}`}
                scores={[
                  ["Session", r.overall, 10],
                  ["Facilitation", r.facilitation, 10],
                  ["Food", r.food, 5],
                ]}
                extra={r.prepTime && `Prepared ${r.prepTime.toLowerCase()}`}
                answers={[
                  ["Facilitator could have done better", r.facilitatorBetter],
                  ["Facilitator did really well", r.facilitatorWell],
                  ["Worked well", r.workedWell],
                  ["Didn't work so well", r.notSoWell],
                  ["Suggestions", r.suggestions],
                  ["Topic understood poorly", r.poorTopic],
                  ["Topic grasped well", r.grasped],
                  ["Concepts to dive deeper into", r.diveDeeper],
                  ["Anything else", r.comments],
                ]}
              />
            ))}
          </Entries>
        )}
        {view === "reports" && (
          <Entries empty="No session reports yet.">
            {reports.filter(keep).map((r) => (
              <Entry
                key={r.id}
                heading={`${cohortName(r.cohortId)} · ${r.week}`}
                meta={`${when(r.date)} · ${r.name}`}
                scores={[
                  ["Session", r.overall, 10],
                  ["Food", r.food, 5],
                ]}
                extra={r.prepTime && `Prepared ${r.prepTime.toLowerCase()}`}
                answers={[
                  ["How it went", r.comments],
                  ["On the guide", r.guide],
                  ["Needs from organizers", r.support],
                  ["Topic understood poorly", r.poorTopic],
                  ["Topic grasped well", r.grasped],
                  ["Anything else", r.anythingElse],
                ]}
              />
            ))}
          </Entries>
        )}
        {view === "anonymous" && (
          <Entries empty="No anonymous feedback yet.">
            {anonymous.map((r) => (
              <li key={r.id} className="card px-5 py-4">
                <p className="text-[12px] text-muted">{when(r.date)}</p>
                <p className="mt-1 text-[15px] leading-relaxed whitespace-pre-wrap">{r.message}</p>
              </li>
            ))}
          </Entries>
        )}
        {view === "readings" && <ReadingStats logs={logs} readings={readings} />}
        {view === "final" && <FinalSurveyResults rows={final} cohorts={cohorts} />}
      </div>
    </div>
  );
}

function ReadingStats({ logs, readings }: { logs: ReadingLogRow[]; readings: ReadingRef[] }) {
  const avg = (xs: (number | null)[]) => {
    const v = xs.filter((x): x is number => x !== null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const rows = readings
    .map((r) => {
      const mine = logs.filter((l) => l.readingId === r.id);
      return { ...r, count: mine.length, done: mine.filter((l) => l.done).length, rating: avg(mine.map((l) => l.rating)), minutes: avg(mine.map((l) => l.minutes)) };
    })
    .filter((r) => r.count);
  if (!rows.length) return <p className="text-[15px] text-muted">No fellow has logged a reading yet.</p>;

  return (
    <div className="card px-5">
      <div className="hidden grid-cols-[1fr_90px_110px_90px] gap-4 border-b border-line py-2.5 text-[12px] font-semibold tracking-[0.1em] text-muted uppercase sm:grid">
        <span>Reading</span>
        <span>Rating</span>
        <span>Time taken</span>
        <span>Read</span>
      </div>
      {rows.map((r) => (
        <div key={r.id} className="grid gap-x-4 gap-y-1 border-b border-line py-3 last:border-b-0 sm:grid-cols-[1fr_90px_110px_90px]">
          <p className="text-[15px] font-semibold">
            <span className="mr-2 text-[12px] font-normal text-muted">W{r.week}</span>
            {r.title}
          </p>
          <p className="text-[14px] tabular-nums">{r.rating !== null ? `${r.rating.toFixed(1)} / 5` : "None"}</p>
          <p className="text-[14px] tabular-nums">{r.minutes !== null ? `${Math.round(r.minutes)} min avg` : "None"}</p>
          <p className="text-[14px] tabular-nums">{r.done}</p>
        </div>
      ))}
    </div>
  );
}

function Entries({ empty, children }: { empty: string; children: React.ReactNode[] }) {
  return children.length ? <ul className="space-y-2.5">{children}</ul> : <p className="text-[15px] text-muted">{empty}</p>;
}

function Entry({
  heading,
  meta,
  scores,
  extra,
  answers,
}: {
  heading: string;
  meta: string;
  scores: [string, number | null, number][];
  extra: string;
  answers: [string, string][];
}) {
  return (
    <li className="card px-5 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <p className="text-[15px] font-semibold">{heading}</p>
        <p className="text-[12px] text-muted">{meta}</p>
      </div>
      <p className="mt-1 flex flex-wrap gap-x-4 text-[14px] text-text-secondary">
        {scores
          .filter(([, v]) => v !== null)
          .map(([label, v, max]) => (
            <span key={label}>
              {label} <strong className="text-text tabular-nums">{v}</strong>/{max}
            </span>
          ))}
        {extra && <span>{extra}</span>}
      </p>
      <dl className="mt-2 space-y-2">
        {answers
          .filter(([, v]) => v.trim())
          .map(([label, v]) => (
            <div key={label}>
              <dt className="text-[12px] font-semibold tracking-[0.08em] text-muted uppercase">{label}</dt>
              <dd className="text-[14.5px] leading-relaxed whitespace-pre-wrap">{v}</dd>
            </div>
          ))}
      </dl>
    </li>
  );
}

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Toronto" });
