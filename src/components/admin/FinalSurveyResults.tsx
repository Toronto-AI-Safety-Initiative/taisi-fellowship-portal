"use client";

import { useState } from "react";
import Chips from "@/components/Chips";
import Sheet from "@/components/Sheet";
import type { FinalSurveyRow } from "@/lib/data";
import { SURVEY_PART, rowKey, type Question } from "@/lib/finalSurvey";

type Named = { id: string; name: string };

// Short column names for the answers table; the full question shows on hover.
const SHORT: Record<string, string> = {
  confirm6: "Career full-time",
  confirm0: "Explain the risk",
  confirm1: "Name 5 orgs",
  confirm2: "Lab approaches",
  rsi: "Knows RSI",
  confirm3: "First steps",
  confirm4: "Specific problem",
  confirm5: "Skills gap",
  fellowshipOverall: "Overall",
  recommend: "Recommend",
  discussions: "Discussions helped",
  "parts:Your cohort": "Cohort",
  "parts:Logistics (venue, food, scheduling)": "Logistics",
  workload: "Workload",
  length: "Length",
  format: "Format",
  didWell: "Did well",
  oneNegative: "One negative",
  counterfactual: "Doing instead",
  events: "Events",
  bottlenecks: "Bottlenecks",
  initiatives: "Initiatives",
  "initiatives:other": "Other initiative",
  chat: "1:1 chat",
  premortem: "If not impactful",
  success: "If a wild success",
  mentalHealth: "Mental health",
  memberProgram: "Member program email",
};

// The confirmation form item a question repeats ("confirm3" is item 3).
const startItem = (key: string) => (/^confirm(\d)$/.exec(key) ? Number(key.slice(7)) : null);

type Column = { key: string; label: string; title: string; kind: Question["kind"] | "other" };

// Every answer in the form's order, rows of grids and readings as their own
// columns.
const COLUMNS: Column[] = SURVEY_PART.flatMap((s) =>
  s.questions.flatMap((q): Column[] => {
    if (q.kind === "grid") return q.rows.map((r) => ({ key: rowKey(q, r), label: SHORT[rowKey(q, r)] ?? r, title: `${q.text} ${r}`, kind: "grid" }));
    if (q.kind === "readings") return [1, 2, 3, 4, 5, 6].map((n) => ({ key: rowKey(q, n), label: `Week ${n} readings`, title: `${q.text} Week ${n}`, kind: "readings" }));
    const own: Column = { key: q.id, label: SHORT[q.id] ?? q.text, title: q.text, kind: q.kind };
    return q.kind === "multi" && q.other ? [own, { key: `${q.id}:other`, label: SHORT[`${q.id}:other`] ?? "Other", title: `${q.text} (other)`, kind: "other" }] : [own];
  }),
);
const numeric = (c: Column) => c.kind === "scale" || c.kind === "grid" || c.kind === "readings";
const CHANGE = COLUMNS.filter((c) => startItem(c.key) !== null);

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const fmt = (x: number | null) => (x === null ? "" : x.toFixed(1));
const signed = (x: number | null) => (x === null ? "" : `${x > 0 ? "+" : x < 0 ? "−" : "±"}${Math.abs(x).toFixed(1)}`);
const tone = (x: number | null) => (x === null || Math.abs(x) < 0.05 ? "text-muted" : x > 0 ? "text-live" : "text-danger");
// A long choice shows only its first part in the table ("The current format").
const short = (v: string) => v.split(":")[0];
const when = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { month: "short", day: "numeric", timeZone: "America/Toronto" });

// The admin view of the end of fellowship feedback: how each repeated
// question moved since the confirmation form, everyone's answers as a table,
// and any one fellow's answers in full.
export default function FinalSurveyResults({ rows: all, cohorts }: { rows: FinalSurveyRow[]; cohorts: Named[] }) {
  const [cohort, setCohort] = useState("");
  const [open, setOpen] = useState<FinalSurveyRow | null>(null);
  const cohortName = (id: string) => cohorts.find((c) => c.id === id)?.name ?? "No cohort";
  const rows = all.filter((r) => !cohort || r.cohortId === cohort);
  const value = (r: FinalSurveyRow, key: string) => r.answers[key];
  const nums = (key: string) => rows.map((r) => value(r, key)).filter((v): v is number => typeof v === "number");

  if (!all.length) return <p className="mt-6 text-[15px] text-muted">No end of fellowship feedback yet.</p>;

  return (
    <div className="mt-4 space-y-8">
      <Chips
        size="sm"
        options={["", ...cohorts.filter((c) => all.some((r) => r.cohortId === c.id)).map((c) => c.id)]}
        value={cohort}
        onChange={setCohort}
        format={(id) => (id ? `${cohortName(id)} (${all.filter((r) => r.cohortId === id).length})` : `All cohorts (${all.length})`)}
      />

      <section>
        <h2 className="text-[17px] font-semibold">Change since the start</h2>
        <p className="mt-1 text-[13.5px] text-muted">
          The confirmation form&apos;s questions, asked again. Only fellows who answered both times count. 1 to 7.
        </p>
        <div className="card mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-[14px]">
            <thead>
              <tr className="border-b border-line text-left text-[12.5px] text-muted">
                <th className="px-4 py-2.5 font-semibold">Question</th>
                <th className="px-3 py-2.5 text-right font-semibold">Fellows</th>
                <th className="px-3 py-2.5 text-right font-semibold">At the start</th>
                <th className="px-3 py-2.5 text-right font-semibold">Now</th>
                <th className="px-4 py-2.5 text-right font-semibold">Change</th>
              </tr>
            </thead>
            <tbody>
              {CHANGE.map((c) => {
                const i = startItem(c.key)!;
                const pairs = rows.flatMap((r) => {
                  const before = r.start?.[i];
                  const now = value(r, c.key);
                  return typeof before === "number" && typeof now === "number" ? [{ before, now }] : [];
                });
                const delta = avg(pairs.map((p) => p.now - p.before));
                return (
                  <tr key={c.key} className="border-b border-line last:border-0">
                    <td className="px-4 py-2.5">
                      {c.title}
                      {c.key === "confirm6" && <span className="ml-1.5 text-[12px] text-muted">(adds &quot;full-time&quot; here)</span>}
                    </td>
                    <td className="px-3 py-2.5 text-right text-muted tabular-nums">{pairs.length}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{fmt(avg(pairs.map((p) => p.before)))}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{fmt(avg(pairs.map((p) => p.now)))}</td>
                    <td className={`px-4 py-2.5 text-right font-semibold tabular-nums ${tone(delta)}`}>{signed(delta)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="text-[17px] font-semibold">Answers</h2>
        <p className="mt-1 text-[13.5px] text-muted">
          One row per fellow. For the repeated questions, their start answer comes first. Click a name to read everything they wrote.
        </p>
        <div className="card mt-3 max-h-[75vh] overflow-auto">
          <table className="text-[13.5px]">
            <thead className="sticky top-0 z-20 bg-card">
              <tr className="border-b border-line text-left text-[12.5px] text-muted">
                <th className="sticky left-0 z-10 bg-card px-4 py-2.5 font-semibold">Fellow</th>
                <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Sent</th>
                {COLUMNS.map((c) => (
                  <th key={c.key} title={c.title} className={`px-3 py-2.5 align-bottom font-semibold ${numeric(c) ? "text-right whitespace-nowrap" : "min-w-[140px]"}`}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-line align-top">
                  <td className="sticky left-0 z-10 bg-card px-4 py-2">
                    <button type="button" onClick={() => setOpen(r)} className="text-left font-semibold whitespace-nowrap text-accent hover:underline">
                      {r.name}
                    </button>
                    <span className="block text-[12px] whitespace-nowrap text-muted">{cohortName(r.cohortId)}</span>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-muted">{when(r.sentAt)}</td>
                  {COLUMNS.map((c) => (
                    <td key={c.key} className={`px-3 py-2 ${numeric(c) ? "text-right whitespace-nowrap tabular-nums" : ""}`}>
                      <Cell row={r} column={c} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot className="sticky bottom-0 z-20 bg-card">
              <tr className="border-t border-line text-[12.5px]">
                <td className="sticky left-0 z-10 bg-card px-4 py-2.5 font-semibold">Average</td>
                <td />
                {COLUMNS.map((c) => (
                  <td key={c.key} className={`px-3 py-2.5 ${numeric(c) ? "text-right font-semibold tabular-nums" : "text-muted"}`}>
                    {numeric(c) ? fmt(avg(nums(c.key))) : <Tally rows={rows} column={c} />}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <Sheet panel open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ""} subtitle={open ? `${cohortName(open.cohortId)} · sent ${when(open.sentAt)}` : undefined}>
        {open && <FullAnswers row={open} />}
      </Sheet>
    </div>
  );
}

// One answer in the table. Repeated questions show "start → now".
function Cell({ row, column }: { row: FinalSurveyRow; column: Column }) {
  const v = row.answers[column.key];
  if (v === undefined) return <span className="text-muted/60">·</span>;
  const i = startItem(column.key);
  if (i !== null && typeof v === "number") {
    const before = row.start?.[i];
    if (typeof before !== "number") return <>{v}</>;
    const d = v - before;
    return (
      <span title={`${before} at the start, ${v} now`}>
        <span className="text-muted">{before} → </span>
        <span className={`font-semibold ${tone(d)}`}>{v}</span>
      </span>
    );
  }
  if (typeof v === "number") return <>{v}</>;
  // Long answers are cut to three lines; the whole of it shows on hover and
  // in the fellow's full answers.
  const full = Array.isArray(v) ? v.join(", ") : v;
  const shown = Array.isArray(v) ? v.map(short).join(", ") : column.kind === "text" || column.kind === "other" ? v : short(v);
  return (
    <span title={full} className="line-clamp-3 max-w-[260px]">
      {shown}
    </span>
  );
}

// Under a pick-one or pick-any column: how many picked each answer.
function Tally({ rows, column }: { rows: FinalSurveyRow[]; column: Column }) {
  if (column.kind !== "choice" && column.kind !== "multi") return null;
  const counts = new Map<string, number>();
  for (const r of rows) {
    const v = r.answers[column.key];
    for (const x of Array.isArray(v) ? v : typeof v === "string" ? [v] : []) counts.set(short(x), (counts.get(short(x)) ?? 0) + 1);
  }
  return (
    <span className="block max-w-[260px]">
      {[...counts]
        .sort((a, b) => b[1] - a[1])
        .map(([k, n]) => `${k} ${n}`)
        .join(", ")}
    </span>
  );
}

// Everything one fellow wrote, in the form's order, with their start answers
// beside the repeated questions, their comments and their week 6 session
// feedback.
function FullAnswers({ row }: { row: FinalSurveyRow }) {
  return (
    <div className="space-y-6">
      {SURVEY_PART.map((s) => (
        <section key={s.title} className="space-y-3">
          <h3 className="text-[12px] font-semibold tracking-[0.1em] text-muted uppercase">{s.title}</h3>
          {s.questions.flatMap((q) => {
            const parts =
              q.kind === "grid"
                ? q.rows.map((r) => ({ key: rowKey(q, r), text: `${q.text} ${r}` }))
                : q.kind === "readings"
                  ? [1, 2, 3, 4, 5, 6].map((n) => ({ key: rowKey(q, n), text: `Week ${n} readings` }))
                  : [{ key: q.id, text: q.text }, ...(q.kind === "multi" && q.other ? [{ key: `${q.id}:other`, text: "Other" }] : [])];
            return parts.map(({ key, text }) => {
              const v = row.answers[key];
              if (v === undefined && q.kind !== "readings" && q.kind !== "grid") return null;
              const i = startItem(key);
              const before = i !== null ? row.start?.[i] : undefined;
              return (
                <div key={key}>
                  <p className="text-[13px] font-semibold text-text-secondary">{text}</p>
                  <p className="mt-0.5 text-[14.5px] whitespace-pre-wrap">
                    {v === undefined ? <span className="text-muted">No answer</span> : Array.isArray(v) ? v.join(", ") : String(v)}
                    {typeof before === "number" && typeof v === "number" && (
                      <span className="ml-2 text-[13px] text-muted">
                        {before} at the start, <span className={`font-semibold ${tone(v - before)}`}>{signed(v - before)}</span>
                      </span>
                    )}
                  </p>
                </div>
              );
            });
          })}
        </section>
      ))}
      {row.comments && (
        <section className="space-y-2">
          <h3 className="text-[12px] font-semibold tracking-[0.1em] text-muted uppercase">Comments</h3>
          <p className="text-[14.5px] whitespace-pre-wrap">{row.comments}</p>
        </section>
      )}
      <section className="space-y-3 border-t border-line pt-5">
        <h3 className="text-[12px] font-semibold tracking-[0.1em] text-muted uppercase">Week 6 session feedback</h3>
        {row.session.length ? (
          row.session.map((a) => (
            <div key={a.q}>
              <p className="text-[13px] font-semibold text-text-secondary">{a.q}</p>
              <p className="mt-0.5 text-[14.5px] whitespace-pre-wrap">{a.a}</p>
            </div>
          ))
        ) : (
          <p className="text-[14px] text-muted">None found under their name.</p>
        )}
      </section>
    </div>
  );
}
