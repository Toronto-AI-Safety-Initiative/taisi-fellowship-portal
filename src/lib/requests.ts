import "server-only";
import { choice, create, expire, ids, list, num, remove, str, update, upsert } from "./airtable";
import type { Cohort, Fellow, Visit } from "./data";
import { sendEmail } from "./email";
import { sessionDate } from "./schedule";
import { ATTENDANCE_FIELDS, F, T, type AttendanceStatus, type RequestKind, type RequestStatus } from "./schema";

// Session requests: a fellow missing one session, switching to another
// cohort for it, or both. See REQUEST_KINDS in schema.ts.

export type SessionRequest = {
  id: string;
  fellowId: string;
  week: number;
  date: string;
  fromId: string;
  toId: string;
  kind: RequestKind;
  status: RequestStatus;
  reason: string;
  tellFacilitator: boolean;
  decidedBy: string;
  decidedAt: string;
  created: string;
};

export async function getRequests(): Promise<SessionRequest[]> {
  const f = F.requests;
  const rows = await list(T.requests, { fields: Object.values(f), cache: { tags: ["requests"] } });
  return rows.map((r) => ({
    id: r.id,
    fellowId: ids(r.fields[f.fellow])[0] || "",
    week: num(r.fields[f.week]) ?? 0,
    date: str(r.fields[f.date]),
    fromId: ids(r.fields[f.from])[0] || "",
    toId: ids(r.fields[f.to])[0] || "",
    kind: (choice(r.fields[f.kind]) || "Can't make it") as RequestKind,
    status: (choice(r.fields[f.status]) || "Pending") as RequestStatus,
    reason: str(r.fields[f.reason]).trim(),
    tellFacilitator: r.fields[f.tellFacilitator] === true,
    decidedBy: str(r.fields[f.decidedBy]),
    decidedAt: str(r.fields[f.decidedAt]),
    created: r.createdTime,
  }));
}

const ABSENT: (AttendanceStatus | "")[] = ["Absent with warning", "Absent without warning"];
const WARNED = "Absent with warning" satisfies AttendanceStatus;
export const isOpen = (r: SessionRequest) => r.status === "Pending" || r.status === "Waiting";

// Who is expected at each cohort's session in a week: its own fellows who
// aren't away or already marked absent, plus visitors. Open requests are
// counted apart, as people asking to join or leave.
export type Headcount = { expected: number; joining: number; leaving: number };
export function headcounts(cohorts: Cohort[], fellows: Fellow[], visits: Visit[], requests: SessionRequest[], week: number) {
  const active = fellows.filter((f) => !f.status);
  const out = new Map<string, Headcount>();
  for (const c of cohorts) {
    const home = active.filter((f) => f.cohortIds[0] === c.id);
    const away = (f: Fellow) => visits.some((v) => v.fellowId === f.id && v.week === week && v.cohortId !== c.id);
    const staying = home.filter((f) => !away(f) && !ABSENT.includes(f.attendance[week] ?? ""));
    const visitors = visits.filter((v) => v.week === week && v.cohortId === c.id && active.some((f) => f.id === v.fellowId && f.cohortIds[0] !== c.id));
    const open = requests.filter((r) => isOpen(r) && r.week === week);
    out.set(c.id, {
      expected: staying.length + visitors.length,
      joining: open.filter((r) => r.toId === c.id).length,
      // Only those still counted as coming: "can't make it" is already out.
      leaving: open.filter((r) => r.fromId === c.id && r.toId && staying.some((f) => f.id === r.fellowId)).length,
    });
  }
  return out;
}

// Open requests that, with this one, form a loop (A to B, B to A; or A to B,
// B to C, C to A ...) in the same week, each from a different fellow. A loop
// leaves every cohort's numbers as they were, so it's approved at once.
export function findLoop(request: SessionRequest, requests: SessionRequest[]): SessionRequest[] | null {
  const open = requests.filter((r) => isOpen(r) && r.week === request.week && r.toId && r.id !== request.id && r.fellowId !== request.fellowId);
  const walk = (at: string, path: SessionRequest[]): SessionRequest[] | null => {
    if (at === request.fromId) return path;
    if (path.length >= 6) return null;
    for (const r of open) {
      if (r.fromId !== at || path.some((p) => p.id === r.id || p.fellowId === r.fellowId)) continue;
      const found = walk(r.toId, [...path, r]);
      if (found) return found;
    }
    return null;
  };
  return request.toId ? walk(request.toId, []) : null;
}

// Puts a fellow in another cohort's session for one week (replacing any other
// move that week), and marks them absent from their own if nothing's there.
export async function planMove(fellow: Fellow, cohort: Cohort, week: number, by: string, visits: Visit[]) {
  const others = visits.filter((v) => v.fellowId === fellow.id && v.week === week && v.cohortId !== cohort.id);
  await remove(T.visits, others.map((v) => v.id));
  await upsert(T.visits, F.visits.key, [
    {
      [F.visits.key]: `${cohort.id}:${week}:${fellow.id}`,
      [F.visits.name]: `Week ${week} · ${fellow.name} at ${cohort.label}`,
      [F.visits.fellow]: [fellow.id],
      [F.visits.cohort]: [cohort.id],
      [F.visits.week]: week,
      [F.visits.addedBy]: by,
      [F.visits.planned]: true,
    },
  ]);
  if (!fellow.attendance[week]) await markAbsent(fellow, week);
  await expire("visits", "roster");
}

export async function markAbsent(fellow: Fellow, week: number) {
  await update(T.fellows, [{ id: fellow.id, fields: { [ATTENDANCE_FIELDS[week]]: WARNED } }]);
}

// "Sat, Oct 10"
export const dayDate = (date: string) => (date ? new Date(`${date}T12:00:00Z`).toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }) : "");
// "6 pm", "5:30 pm"
const clock = (hhmm: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) return hhmm;
  const h = Number(m[1]);
  return `${h % 12 || 12}${m[2] === "00" ? "" : `:${m[2]}`} ${h < 12 ? "am" : "pm"}`;
};
export const sessionLine = (c: Cohort, week: number) =>
  [dayDate(sessionDate(c.meeting.first, week) ?? ""), c.meeting.start && c.meeting.end ? `${clock(c.meeting.start)} to ${clock(c.meeting.end)}` : "", [c.location, c.address].filter(Boolean).join(", ")]
    .filter(Boolean)
    .join(", ");

const facilitatorOf = (c: Cohort) => (c.facilitatorNames.length ? `${c.facilitatorNames.map((n) => n.split(" ")[0]).join(" and ")}'s cohort` : c.label);

// Emails the fellow, and records it in Sent Emails so it shows on the admin
// People tab. A failure to send is logged, not thrown: the decision stands.
export async function emailFellow(fellow: Fellow, subject: string, paragraphs: string[]) {
  const to = fellow.email || fellow.emails[0];
  if (!to) return false;
  try {
    const { html } = await sendEmail({ to, subject, paragraphs, noReply: true });
    await create(
      T.sentEmails,
      [{ [F.sentEmails.subject]: subject, [F.sentEmails.to]: to, [F.sentEmails.kind]: "Session request", [F.sentEmails.body]: html, [F.sentEmails.sentAt]: new Date().toISOString(), [F.sentEmails.fellow]: [fellow.id] }],
      { typecast: true },
    ).catch((err) => console.error("logging sent email", err));
    return true;
  } catch (err) {
    console.error("session request email", err);
    return false;
  }
}

// Approves requests: moves each fellow, records the decision, and tells them.
export async function approve(requests: SessionRequest[], by: string, ctx: { fellows: Fellow[]; cohorts: Cohort[]; visits: Visit[] }) {
  for (const r of requests) {
    const fellow = ctx.fellows.find((f) => f.id === r.fellowId);
    const to = ctx.cohorts.find((c) => c.id === r.toId);
    if (!fellow || !to) continue;
    await planMove(fellow, to, r.week, by, ctx.visits);
    await update(T.requests, [{ id: r.id, fields: { [F.requests.status]: "Approved", [F.requests.decidedBy]: by, [F.requests.decidedAt]: new Date().toISOString() } }], { typecast: true });
    await emailFellow(fellow, `You're switching to ${facilitatorOf(to)} for week ${r.week}`, [
      `Hi ${fellow.name.split(" ")[0]},`,
      `Your request is approved: for week ${r.week} you're joining ${facilitatorOf(to)} instead of your usual session.`,
      `When and where: ${sessionLine(to, r.week)}.`,
      `Your portal shows it too. See you there!`,
      `This is an automatic email, so replies aren't read.`,
      `TAISI`,
    ]);
  }
  await expire("requests");
}

export async function decline(r: SessionRequest, by: string, ctx: { fellows: Fellow[]; cohorts: Cohort[] }) {
  const fellow = ctx.fellows.find((f) => f.id === r.fellowId);
  const to = ctx.cohorts.find((c) => c.id === r.toId);
  await update(T.requests, [{ id: r.id, fields: { [F.requests.status]: "Declined", [F.requests.decidedBy]: by, [F.requests.decidedAt]: new Date().toISOString() } }], { typecast: true });
  if (fellow && to) {
    await emailFellow(fellow, `About your request to switch for week ${r.week}`, [
      `Hi ${fellow.name.split(" ")[0]},`,
      `We couldn't fit you into ${facilitatorOf(to)} for week ${r.week}.`,
      r.kind === "Can't make it" ? "We've noted that you can't make your own session that week." : "You're still in your own cohort's session that week.",
      `This is an automatic email. If you have questions, ask your facilitator or the organizers.`,
      `TAISI`,
    ]);
  }
  await expire("requests");
}

// Moves a fellow to another cohort for good, and tells them.
export async function approvePermanent(r: SessionRequest, by: string, ctx: { fellows: Fellow[]; cohorts: Cohort[] }) {
  const fellow = ctx.fellows.find((f) => f.id === r.fellowId);
  const to = ctx.cohorts.find((c) => c.id === r.toId);
  if (!fellow || !to) return;
  await update(T.fellows, [{ id: fellow.id, fields: { [F.fellows.cohort]: [to.id] } }]);
  await update(T.requests, [{ id: r.id, fields: { [F.requests.status]: "Approved", [F.requests.decidedBy]: by, [F.requests.decidedAt]: new Date().toISOString() } }], { typecast: true });
  const day = to.meeting.day ? `${to.meeting.day}s` : "";
  await emailFellow(fellow, `You're moving to ${facilitatorOf(to)}`, [
    `Hi ${fellow.name.split(" ")[0]},`,
    `Your request is approved: from now on you're in ${facilitatorOf(to)}.`,
    `They meet ${[day, to.meeting.start && to.meeting.end ? `${clock(to.meeting.start)} to ${clock(to.meeting.end)}` : "", [to.location, to.address].filter(Boolean).join(", ")].filter(Boolean).join(", ")}.`,
    `Your portal shows your new cohort now.`,
    `This is an automatic email, so replies aren't read.`,
    `TAISI`,
  ]);
  await expire("requests", "roster");
}

// Requests as the admin and facilitator lists show them, open ones first:
// who, which week, from and to where, how full the cohort they'd join is,
// and who decided. `reasonFor` says whether this viewer may see the reason.
export type RequestRow = {
  id: string;
  permanent: boolean;
  name: string;
  when: string;
  from: string;
  to: string;
  kind: RequestKind;
  status: RequestStatus;
  reason: string;
  decided: string;
  sent: string;
  toCount: Headcount | null;
};
// "Oct 7, 3:42 pm", in Toronto.
export const sentAt = (iso: string) =>
  iso ? new Date(iso).toLocaleString("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Toronto" }).replace(/\./g, "") : "";
export function describe(rows: SessionRequest[], ctx: { fellows: Fellow[]; cohorts: Cohort[]; visits: Visit[]; requests: SessionRequest[] }, reasonFor: (r: SessionRequest) => boolean): RequestRow[] {
  const label = (id: string) => {
    const c = ctx.cohorts.find((x) => x.id === id);
    return c ? facilitatorOf(c) : "";
  };
  return [...rows]
    .sort((a, b) => Number(isOpen(b)) - Number(isOpen(a)) || a.date.localeCompare(b.date) || a.created.localeCompare(b.created))
    .map((r) => ({
      id: r.id,
      permanent: r.kind === "Permanent change",
      name: ctx.fellows.find((f) => f.id === r.fellowId)?.name ?? "Someone",
      when: r.kind === "Permanent change" ? `Permanent, asked ${dayDate(r.created.slice(0, 10))}` : `Week ${r.week} · ${dayDate(r.date)}`,
      from: label(r.fromId),
      to: label(r.toId),
      kind: r.kind,
      status: r.status,
      reason: reasonFor(r) ? r.reason : "",
      sent: sentAt(r.created),
      decided: r.decidedBy
        ? `${r.decidedBy}${r.decidedAt ? `, ${new Date(r.decidedAt).toLocaleDateString("en-CA", { month: "short", day: "numeric", timeZone: "America/Toronto" })}` : ""}`
        : "",
      toCount: !r.toId
        ? null
        : r.kind === "Permanent change"
          ? {
              expected: ctx.fellows.filter((f) => !f.status && f.cohortIds[0] === r.toId).length,
              joining: ctx.requests.filter((x) => isOpen(x) && x.kind === "Permanent change" && x.toId === r.toId).length,
              leaving: ctx.requests.filter((x) => isOpen(x) && x.kind === "Permanent change" && x.fromId === r.toId).length,
            }
          : (headcounts(ctx.cohorts, ctx.fellows, ctx.visits, ctx.requests, r.week).get(r.toId) ?? null),
    }));
}

// Worth listing: sessions still to come, or decided in the last two weeks.
export const recent = (r: SessionRequest, today: string) =>
  r.status !== "Withdrawn" && ((r.kind === "Permanent change" && isOpen(r)) || r.date >= today || (!!r.decidedAt && Date.now() - Date.parse(r.decidedAt) < 14 * 864e5));
