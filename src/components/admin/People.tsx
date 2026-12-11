"use client";

import FeedbackPeek from "@/components/FeedbackPeek";
import FormIcon from "@/components/FormIcon";
import type { Answer } from "@/lib/feedbackQuestions";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Chips from "@/components/Chips";
import { CohortCard, DocLink } from "@/components/admin/Cohorts";
import type { Cohort, Highlight, SentEmail } from "@/lib/data";
import Sheet from "@/components/Sheet";
import PersonPanel, { type Background } from "@/components/admin/PersonPanel";
import StatTiles, { type Metric, type WeekCounts } from "@/components/admin/StatTiles";
import { send } from "@/lib/client";
import { ATTENDANCE, ATTENDANCE_FIELDS, FELLOW_STATUSES, type AttendanceStatus } from "@/lib/schema";

export type SignupRequest = { id: string; email: string; name: string; created: string };
export type Candidate = { id: string; role: "fellow" | "facilitator"; name: string; detail: string };
export type PersonRow = {
  id: string;
  role: "fellow" | "facilitator";
  name: string;
  email: string;
  discord: string;
  account: string; // the email they signed up with, or ""
  confirmed: boolean;
  status: string; // "" while in the fellowship
  statusReason: string;
  // Fellows only: each week's attendance, and where they went on weeks they
  // sat in on another cohort.
  attendance: Record<number, AttendanceStatus | "">;
  // Fellows: their own cohort, where attendance is marked.
  cohortId: string;
  visited: Record<number, string>;
  // Fellows only: weeks an admin has moved them to another cohort for, not
  // yet marked as come by that cohort's facilitator.
  moves: { week: number; cohortId: string; label: string }[];
  // Emails the organizers sent them, newest first.
  sent: SentEmail[];
  // Fellows: weeks a facilitator highlighted them in a session report.
  highlights: Highlight[];
  // Fellows: weeks they sent session feedback.
  feedback: number[];
  // Their answers by week, or null where they sent it anonymously.
  answers?: Record<number, Answer[] | null>;
  // Facilitators: by cohort, then week, each session held so far: "" when
  // they led it, else the substitute's name.
  led?: Record<string, Record<number, string>>;
};
// `cohort` is missing for the "Not in a cohort" group.
export type CohortGroup = { id: string; label: string; meeting: string; people: PersonRow[]; cohort?: Cohort };

// Filters that can be combined: each one narrows the list further.
const FILTERS = ["noAccount", "notConfirmed", "highlighted"] as const;
type Filter = (typeof FILTERS)[number];
const FILTER_LABEL: Record<Filter, string> = { noAccount: "No account yet", notConfirmed: "Not confirmed yet", highlighted: "★ Highlighted by a facilitator" };
const WEEKS = Object.keys(ATTENDANCE_FIELDS).map(Number);

export const MARK: Record<AttendanceStatus, { short: string; style: string }> = {
  "Fully present": { short: "P", style: "bg-accent text-white" },
  "Left early": { short: "L", style: "bg-amber-mist text-plum-deep" },
  "Absent with warning": { short: "A", style: "bg-black/[0.08] text-text" },
  "Absent without warning": { short: "X", style: "bg-danger text-white" },
  "Attended different cohort": { short: "V", style: "border border-accent text-accent" },
};

// Everyone by cohort: facilitators and fellows, their contact details,
// whether they've signed up and filled in the confirmation form, attendance, and whether
// they're still in the fellowship. Sign-ups from unknown emails wait at the
// top.
export default function People({
  requests,
  candidates,
  groups,
  facilitatorList,
  backgrounds,
  extraStats = [],
  attendanceWeeks = [],
}: {
  // More numbers the server worked out, for the tiles at the top, and the
  // attendance chart's weeks.
  extraStats?: Metric[];
  attendanceWeeks?: WeekCounts[];
  backgrounds: Record<string, Background>;
  requests: SignupRequest[];
  candidates: Candidate[];
  groups: CohortGroup[];
  facilitatorList: { id: string; name: string }[];
}) {
  const [filters, setFilters] = useState<Filter[]>([]);
  const [layout, setLayout] = useState<"cohorts" | "list">("cohorts");
  const [viewing, setViewing] = useState<PersonRow | null>(null);
  // Clicking the same name again closes the panel.
  const open = (p: PersonRow) => setViewing((v) => (v?.id === p.id ? null : p));
  const [details, setDetails] = useState<CohortGroup | null>(null);
  const [editing, setEditing] = useState<PersonRow | null>(null);
  const [marking, setMarking] = useState<{ person: PersonRow; week: number } | null>(null);
  const cohorts = groups.flatMap((g) => (g.cohort ? [{ id: g.id, label: g.label, meeting: g.meeting }] : []));
  const everyone = [...new Map(groups.flatMap((g) => g.people).map((p) => [p.id, p])).values()];
  const fellows = everyone.filter((p) => p.role === "fellow" && !p.status);
  const facilitators = everyone.filter((p) => p.role === "facilitator");
  const left = everyone.filter((p) => p.status).length;
  const keep = (p: PersonRow) =>
    (!filters.includes("noAccount") || !p.account) &&
    (!filters.includes("notConfirmed") || (p.role === "fellow" && !p.confirmed)) &&
    (!filters.includes("highlighted") || p.highlights.length > 0);

  return (
    <div>
      <StatTiles
        metrics={[
          { key: "confirmed", value: `${fellows.filter((f) => f.confirmed).length} of ${fellows.length}`, label: "fellows filled out the confirmation form" },
          { key: "fellowAccounts", value: `${fellows.filter((f) => f.account).length} of ${fellows.length}`, label: "fellows have an account" },
          { key: "facilitatorAccounts", value: `${facilitators.filter((f) => f.account).length} of ${facilitators.length}`, label: "facilitators have an account" },
          { key: "left", value: String(left), label: "dropped out or declined" },
          { key: "discord", value: `${fellows.filter((f) => f.discord).length} of ${fellows.length}`, label: "fellows gave a Discord ID" },
          ...extraStats,
        ]}
        weeks={attendanceWeeks}
      />

      {requests.length > 0 && (
        <section className="mt-8">
          <p className="text-[14px] text-text-secondary">
            These emails aren&apos;t on any application. Pick who each one is and they&apos;ll get a link to set a password.
          </p>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            {requests.map((r) => (
              <RequestCard key={r.id} request={r} candidates={candidates} />
            ))}
          </div>
        </section>
      )}

      <div className={`mt-8 ${viewing ? "lg:grid lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start lg:gap-5" : ""}`}>
        {viewing && (
          <PersonPanel placement="inline" key={viewing.id} name={viewing.name} background={backgrounds[viewing.id]} onClose={() => setViewing(null)} />
        )}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <Chips size="sm" options={["cohorts", "list"] as const} value={layout} onChange={setLayout} format={(l) => (l === "cohorts" ? "By cohort" : "One list")} />
              <div className="flex items-center gap-2" role="group" aria-label="Show only">
                {filters.length > 0 && <span className="text-[13px] text-text-secondary tabular-nums">{everyone.filter(keep).length} shown</span>}
                {filters.length > 0 && (
                  <button type="button" className="text-[12.5px] font-semibold text-muted hover:text-accent" onClick={() => setFilters([])}>
                    Clear
                  </button>
                )}
                {FILTERS.map((f) => {
                  const on = filters.includes(f);
                  return (
                    <button
                      key={f}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setFilters((list) => (on ? list.filter((x) => x !== f) : [...list, f]))}
                      className={`border px-2.5 py-1 text-[12.5px] font-semibold ${on ? "border-accent bg-accent text-white" : "border-line text-text-secondary hover:border-accent hover:text-accent"}`}
                    >
                      {FILTER_LABEL[f]}
                    </button>
                  );
                })}
              </div>
            </div>
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-text-secondary">
              {Object.entries(MARK).map(([status, m]) => (
                <span key={status} className="flex items-center gap-1.5">
                  <span className={`inline-flex h-4.5 w-4.5 items-center justify-center rounded text-[10.5px] font-semibold ${m.style}`}>{m.short}</span>
                  {status}
                </span>
              ))}
              <span className="flex items-center gap-1.5">
                <span className={`inline-flex h-4.5 w-4.5 items-center justify-center rounded text-[10.5px] font-semibold ${LED.held}`}>F</span>
                Facilitated
              </span>
              <span className="flex items-center gap-1.5">
                <span className={`inline-flex h-4.5 w-4.5 items-center justify-center rounded text-[10.5px] font-semibold ${LED.sub}`}>S</span>
                Substitute (hover for who)
              </span>
              <span className="flex items-center gap-1.5">
                <FormIcon />
                Session feedback (click to read)
              </span>
              <span className="flex items-center gap-1.5">
                <FormIcon anonymous />
                Session feedback, anonymous
              </span>
            </p>
          </div>

          {layout === "list" && (
            <div className="mt-6">
              <div className="mb-2 flex justify-end">
                {everyone.some((p) => !p.status && p.email) && (
                  <CopyButton text={everyone.filter((p) => keep(p) && !p.status && p.email).map((p) => p.email).join(", ")} label="Copy these emails" />
                )}
              </div>
              <PeopleTable
                rows={everyone.filter(keep).sort((x, y) => Number(!!x.status) - Number(!!y.status) || x.name.localeCompare(y.name))}
                cohortOf={(id) =>
                  groups
                    .filter((g) => g.cohort && g.people.some((p) => p.id === id))
                    .map((g) => g.label)
                    .join(", ")
                }
                onStatus={setEditing} onMark={(person, week) => setMarking({ person, week })}
                onOpen={open}
              />
            </div>
          )}

          {layout === "cohorts" && groups.map((g) => {
            const shown = g.people.filter(keep);
            if (!shown.length && filters.length) return null;
            const emails = g.people.filter((p) => !p.status).map((p) => p.email).filter(Boolean);
            return (
              <section key={g.id || "none"} className="mt-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p>
                    <span className="text-[16px] font-semibold">{g.label}</span>
                    {g.meeting && <span className="ml-2 text-[13px] text-muted">{g.meeting}</span>}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]">
                    {g.cohort && (
                      <>
                        <a href={`/?cohort=${g.id}`} className="font-semibold text-accent hover:underline">
                          Cohort page
                        </a>
                        <a
                          href={`/preview/fellow?cohort=${g.id}`}
                          className="font-semibold text-accent hover:underline"
                          title={`See the portal as a fellow in ${g.label} sees it. Nothing done there is saved.`}
                        >
                          Preview as a fellow
                        </a>
                        <DocLink key={g.cohort.sessionDoc} cohortId={g.id} cohortName={g.label} doc={g.cohort.sessionDoc} />
                        <button type="button" className="font-semibold text-muted hover:text-accent" onClick={() => setDetails(g)}>
                          Edit details
                        </button>
                      </>
                    )}
                    {emails.length > 0 && <CopyButton text={emails.join(", ")} label={emails.length === 1 ? "Copy email" : `Copy ${emails.length} emails`} />}
                  </div>
                </div>
                <PeopleTable rows={shown} cohortId={g.id} onStatus={setEditing} onMark={(person, week) => setMarking({ person, week })} onOpen={open} />
              </section>
            );
          })}
        </div>
      </div>



      <Sheet open={!!details} onClose={() => setDetails(null)} title={details?.label ?? ""}>
        {details?.cohort && (
          <CohortCard key={details.id} cohort={details.cohort} facilitators={facilitatorList} count={details.people.filter((p) => p.role === "fellow").length} />
        )}
      </Sheet>


      <Sheet small open={!!marking} onClose={() => setMarking(null)} title={marking ? `${marking.person.name} · Week ${marking.week}` : ""}>
        {marking && <MarkForm key={`${marking.person.id}:${marking.week}`} person={marking.person} week={marking.week} onDone={() => setMarking(null)} />}
      </Sheet>

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing ? editing.name : ""} subtitle={editing?.status ? `Currently: ${editing.status}` : "Currently in the fellowship"}>
        {editing && (
          <div className="space-y-6">
            <CohortForm
              key={`c-${editing.id}`}
              person={editing}
              cohorts={cohorts}
              current={groups.find((g) => g.cohort && g.people.some((p) => p.id === editing.id))?.id ?? ""}
              onDone={() => setEditing(null)}
            />
            <StatusForm key={editing.id} person={editing} onDone={() => setEditing(null)} />
          </div>
        )}
      </Sheet>
    </div>
  );
}

// One table of people. `cohortOf` adds a Cohort column, for the single list.
function PeopleTable({
  rows,
  cohortId,
  cohortOf,
  onStatus,
  onMark,
  onOpen,
}: {
  rows: PersonRow[];
  // The cohort this table is for, when it's one cohort's.
  cohortId?: string;
  cohortOf?: (id: string) => string;
  onStatus: (p: PersonRow) => void;
  onMark: (p: PersonRow, week: number) => void;
  onOpen: (p: PersonRow) => void;
}) {
  return (
    <div className="card mt-2 overflow-x-auto px-4">
      {/* Fixed column widths, the same in every cohort's table, so the week
          columns line up down the page. Email takes what's left. */}
      <table className="w-full min-w-[1000px] table-fixed border-collapse text-[14px]">
        <colgroup>
          <col className="w-[250px]" />
          {cohortOf && <col className="w-[170px]" />}
          <col />
          <col className="w-[180px]" />
          <col className="w-[110px]" />
          {WEEKS.map((w) => (
            <col key={w} className="w-11" />
          ))}
          <col className="w-[120px]" />
        </colgroup>
        <thead>
          <tr className="border-b border-line text-left text-[12px] font-semibold tracking-[0.08em] text-muted uppercase">
            <th className="py-2 pr-4 font-semibold">Name</th>
            {cohortOf && <th className="py-2 pr-4 font-semibold">Cohort</th>}
            <th className="py-2 pr-4 font-semibold">Email</th>
            <th className="py-2 pr-4 font-semibold">Discord</th>
            <th className="py-2 pr-4 text-center font-semibold">Confirmation form</th>
            {WEEKS.map((w) => (
              <th key={w} className="w-11 px-1 py-2 text-center font-semibold">
                W{w}
              </th>
            ))}
            <th className="py-2 pl-3 text-right font-semibold">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id} className={`group border-b border-line last:border-b-0 ${p.status ? "opacity-55" : ""}`}>
              <td className="py-2 pr-4">
                {p.role === "fellow" ? (
                  <button
                    type="button"
                    title={p.account ? `Signed up as ${p.account}` : "No account yet"}
                    className={`font-medium whitespace-nowrap hover:text-accent hover:underline ${p.account ? "" : "text-muted/70"}`}
                    onClick={() => onOpen(p)}
                  >
                    {p.name}
                  </button>
                ) : (
                  <>
                    <span className={`font-medium whitespace-nowrap ${p.account ? "" : "text-muted/70"}`} title={p.account ? `Signed up as ${p.account}` : "No account yet"}>
                      {p.name}
                    </span>
                    <a href={`/preview/facilitator?as=${p.id}`} className="ml-2 text-[12.5px] font-semibold text-accent hover:underline" title={`See the portal as ${p.name} sees it. Nothing done there is saved.`}>
                      Preview
                    </a>
                  </>
                )}
                <span
                  className={`ml-2 rounded-full px-1.5 text-[11px] leading-[18px] font-medium ${
                    p.role === "facilitator" ? "bg-accent/10 text-accent" : "bg-black/[0.05] text-text-secondary"
                  }`}
                >
                  {p.role === "facilitator" ? "Facilitator" : "Fellow"}
                </span>
                {p.status && p.statusReason && <span className="mt-0.5 block max-w-[320px] text-[12.5px] text-muted">{p.statusReason}</span>}
              </td>
              {cohortOf && <td className="py-2 pr-4 text-[13px] text-text-secondary">{cohortOf(p.id) || <span className="text-muted">None</span>}</td>}
              <td className="py-2 pr-4">{p.email ? <Copyable text={p.email} /> : <span className="text-muted">None</span>}</td>
              <td className="py-2 pr-4">{p.discord ? <Copyable text={p.discord} /> : <span className="text-muted">{p.role === "fellow" ? "Not yet" : ""}</span>}</td>
              <td className="py-2 pr-4 text-center">{p.role === "fellow" ? p.confirmed ? <Done /> : <Missing /> : null}</td>
              {WEEKS.map((w) => {
                const status = p.role === "fellow" ? p.attendance[w] : "";
                const move = p.role === "fellow" ? p.moves.find((m) => m.week === w) : undefined;
                const stars = p.highlights.filter((h) => h.week === w);
                return (
                  <td key={w} className="relative px-1 py-2 text-center">
                    {p.feedback?.includes(w) && <FeedbackPeek name={p.name} week={w} answers={p.answers?.[w] ?? null} className="absolute top-0.5 left-0.5 leading-none" />}
                    {stars.length > 0 && (
                      <span
                        className="absolute top-0.5 right-0 text-[12px] leading-none text-amber-deep"
                        title={stars.map((h) => `Highlighted by ${h.by}${h.note ? `: "${h.note}"` : ""}`).join("\n")}
                        aria-label="Highlighted by a facilitator"
                      >
                        ★
                      </span>
                    )}
                    {p.role === "facilitator" ? (
                      <LedMark led={p.led} cohortId={cohortId} week={w} />
                    ) : p.role === "fellow" && p.cohortId ? (
                      <button type="button" onClick={() => onMark(p, w)} title="Change attendance" className="rounded hover:ring-1 hover:ring-accent">
                    {move && status !== "Attended different cohort" ? (
                      <span
                        title={`Moved to ${move.label} for this week${status ? ` (${status} until marked present there)` : ""}`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded border border-dashed border-accent text-[12px] font-semibold text-accent"
                      >
                        →
                      </span>
                    ) : status ? (
                      <span
                        title={p.visited[w] ? `Went to ${p.visited[w]}` : status}
                        className={`inline-flex h-6 w-6 items-center justify-center rounded text-[12px] font-semibold ${MARK[status].style}`}
                      >
                        {MARK[status].short}
                      </span>
                    ) : (
                      <span className="inline-flex h-6 w-6 items-center justify-center text-muted/50" aria-label="Not marked">
                        ·
                      </span>
                    )}
                      </button>
                    ) : (
                      <span className="text-muted/50">·</span>
                    )}
                  </td>
                );
              })}
              <td className="py-2 pl-3 text-right">
                {/* Dropped out or declined shows here; for everyone else the
                    way to mark it appears when the row is hovered or focused. */}
                {p.role === "fellow" && (
                  <button
                    type="button"
                    onClick={() => onStatus(p)}
                    title={p.statusReason || undefined}
                    className={`whitespace-nowrap text-[13px] font-semibold hover:text-accent ${
                      p.status ? "text-danger" : "text-muted opacity-0 group-hover:opacity-100 focus:opacity-100"
                    }`}
                  >
                    {p.status || "Edit"}
                  </button>
                )}
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={(cohortOf ? 6 : 5) + WEEKS.length} className="py-3 text-[14px] text-muted">
                No one yet.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

// Pick a status, then confirm.
// Sets or clears one week's attendance for a fellow, as their facilitator would.
function MarkForm({ person, week, onDone }: { person: PersonRow; week: number; onDone: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const current = person.attendance[week] || "Not marked";
  async function mark(value: string) {
    setBusy(true);
    setError("");
    const result = await send("PUT", "/api/attendance", { cohort: person.cohortId, week, fellow: person.id, status: value === "Not marked" ? null : value });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    onDone();
    router.refresh();
  }
  return (
    <div className={busy ? "opacity-60" : ""}>
      <Chips label="Attendance" options={[...ATTENDANCE, "Not marked"]} value={current} onChange={mark} />
      {error && <p className="mt-2 text-[13px] text-danger">{error}</p>}
    </div>
  );
}

// Moves a fellow to another cohort for good. Their attendance so far stays.
function CohortForm({ person, cohorts, current, onDone }: { person: PersonRow; cohorts: { id: string; label: string; meeting: string }[]; current: string; onDone: () => void }) {
  const router = useRouter();
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const target = cohorts.find((c) => c.id === to);

  async function save() {
    setBusy(true);
    setError("");
    const result = await send("PATCH", "/api/admin/fellows", { fellow: person.id, cohort: to });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    onDone();
    router.refresh();
  }

  return (
    <div>
      <Chips
        label="Cohort"
        options={cohorts.map((c) => c.id)}
        value={to || current}
        onChange={(id) => setTo(id === current ? "" : id)}
        format={(id) => cohorts.find((c) => c.id === id)?.label ?? ""}
        size="sm"
      />
      {target && (
        <div className="mt-3 rounded-xl bg-paper px-4 py-3">
          <p className="text-[14px]">
            Move <strong>{person.name}</strong> to <strong>{target.label}</strong>
            {target.meeting && ` (${target.meeting})`} for good? Their attendance so far stays on record.
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" className="btn btn-primary px-3 py-1.5 text-[13px]" disabled={busy} onClick={save}>
              {busy ? "Moving…" : "Move them"}
            </button>
            <button type="button" className="btn btn-secondary px-3 py-1.5 text-[13px]" onClick={() => setTo("")}>
              Cancel
            </button>
          </div>
          {error && <p className="mt-2 text-[13px] text-danger">{error}</p>}
        </div>
      )}
    </div>
  );
}

function StatusForm({ person, onDone }: { person: PersonRow; onDone: () => void }) {
  const router = useRouter();
  const [target, setTarget] = useState<string | null>(null);
  const [reason, setReason] = useState(person.statusReason);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Choosing their current status again edits the reason.
  const options = ["", ...FELLOW_STATUSES].filter((s) => s || person.status);
  const label = (s: string) => s || "In the fellowship";

  if (target === null) return <Chips label="Change to" options={options} value="" onChange={setTarget} format={label} />;

  async function save() {
    setBusy(true);
    setError("");
    const result = await send("PATCH", "/api/admin/fellows", { fellow: person.id, status: target, reason });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    onDone();
    router.refresh();
  }

  return (
    <div>
      <p className="text-[15px] leading-relaxed">
        Mark <strong>{person.name}</strong> as <strong>{label(target!).toLowerCase()}</strong>?
      </p>
      <p className="mt-2 text-[14px] text-text-secondary">
        {target
          ? "Their facilitator still sees them, greyed out and marked as not participating, and they come off the cohort planner. Their cohort and attendance stay on record, and they can still sign in."
          : "They go back on their cohort's attendance list and into the cohort planner."}
      </p>
      {target && (
        <label className="mt-4 block">
          <span className="text-sm font-semibold">Reason</span>
          <span className="ml-1.5 text-[13px] text-muted">optional, only admins see it</span>
          <textarea className="field mt-1.5" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
      )}
      <div className="mt-5 flex gap-3">
        <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>
          {busy ? "Saving…" : "Yes, change it"}
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => setTarget(null)}>
          Back
        </button>
      </div>
      {error && <p className="mt-2 text-[13px] text-danger">{error}</p>}
    </div>
  );
}


// Selectable text with a copy button beside it.
function Copyable({ text }: { text: string }) {
  return (
    <span className="flex max-w-full min-w-0 items-center gap-1.5">
      <span className="min-w-0 truncate select-all" title={text}>
        {text}
      </span>
      <CopyButton text={text} label="Copy" small />
    </span>
  );
}

function CopyButton({ text, label, small = false }: { text: string; label: string; small?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {}
      }}
      className={small ? "shrink-0 text-[12px] font-semibold text-muted hover:text-accent" : "btn btn-secondary px-3 py-1 text-[13px]"}
    >
      {copied ? "Copied" : label}
    </button>
  );
}


const Done = ({ title }: { title?: string }) => (
  <span className="text-live" title={title}>
    ✓
  </span>
);
const Missing = () => <span className="text-[13px] text-danger">Not yet</span>;

const day = (iso: string) => (iso ? new Date(iso).toLocaleDateString("en-CA", { month: "short", day: "numeric", timeZone: "America/Toronto" }) : "");

// Finding the person behind a sign-up request: names that share a word with
// what they typed come first.
function RequestCard({ request, candidates }: { request: SignupRequest; candidates: Candidate[] }) {
  const router = useRouter();
  const [query, setQuery] = useState(request.name);
  const [picked, setPicked] = useState<Candidate | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const words = query.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  const matches = candidates
    .map((c) => ({ c, score: words.filter((w) => c.name.toLowerCase().includes(w) || c.detail.toLowerCase().includes(w)).length }))
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score || a.c.name.localeCompare(b.c.name))
    .slice(0, 6)
    .map((m) => m.c);

  async function answer(body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    const result = await send("POST", "/api/admin/requests", { id: request.id, email: request.email, ...body });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    router.refresh();
  }

  return (
    <div className="card p-4">
      <p className="font-semibold">{request.name}</p>
      <p className="text-[13px] text-muted">
        {request.email} · {day(request.created)}
      </p>
      {picked ? (
        <div className="mt-3">
          <p className="text-[14px]">
            Send a setup link to <strong>{request.email}</strong> for <strong>{picked.name}</strong> ({picked.role})?
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" className="btn btn-primary px-3 py-1.5 text-[13px]" disabled={busy} onClick={() => answer({ person: picked.id })}>
              {busy ? "Sending…" : "Yes, send it"}
            </button>
            <button type="button" className="btn btn-secondary px-3 py-1.5 text-[13px]" onClick={() => setPicked(null)}>
              Back
            </button>
          </div>
        </div>
      ) : (
        <>
          <input className="field mt-3 px-3 py-1.5 text-[13.5px]" aria-label="Find who this is" placeholder="Find who this is" value={query} onChange={(e) => setQuery(e.target.value)} />
          <ul className="mt-2 space-y-1">
            {matches.map((c) => (
              <li key={c.id}>
                <button type="button" className="w-full rounded-lg px-2 py-1 text-left text-[14px] hover:bg-paper" onClick={() => setPicked(c)}>
                  {c.name} <span className="text-[12.5px] text-muted">· {c.role}{c.detail ? `, ${c.detail}` : ""}</span>
                </button>
              </li>
            ))}
            {words.length > 0 && matches.length === 0 && <li className="px-2 text-[13px] text-muted">No one without an account matches.</li>}
          </ul>
          <button type="button" className="mt-2 text-[12.5px] font-semibold text-muted hover:text-danger" disabled={busy} onClick={() => answer({ dismiss: true })}>
            Dismiss
          </button>
        </>
      )}
      {error && <p className="mt-2 text-[13px] text-danger">{error}</p>}
    </div>
  );
}

// A facilitator's week: F once a session they led has happened, S (with the
// substitute's name on hover) when someone else led it, nothing before then.
const LED = { held: "bg-accent text-white", sub: "border border-dashed border-accent text-accent" };
function LedMark({ led, cohortId, week }: { led?: Record<string, Record<number, string>>; cohortId?: string; week: number }) {
  const held = (cohortId ? [led?.[cohortId]] : Object.values(led ?? {})).map((m) => m?.[week]).filter((v): v is string => v !== undefined);
  if (!held.length) return <span className="text-muted/50">·</span>;
  const subs = held.filter(Boolean);
  return subs.length ? (
    <span title={`Substitute: ${subs.join(", ")}`} className={`inline-flex h-6 w-6 items-center justify-center rounded text-[12px] font-semibold ${LED.sub}`}>
      S
    </span>
  ) : (
    <span title="Facilitated" className={`inline-flex h-6 w-6 items-center justify-center rounded text-[12px] font-semibold ${LED.held}`}>
      F
    </span>
  );
}
