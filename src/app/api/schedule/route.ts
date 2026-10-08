import { NextResponse } from "next/server";
import { fail, int, text, withViewer } from "@/lib/api";
import { create, expire, isRecordId, remove, update, type Fields } from "@/lib/airtable";
import { getChanges, getRoster } from "@/lib/data";
import { F, T } from "@/lib/schema";

// Schedule changes (CHANGE_KINDS in schema.ts). Admins add dates with no
// sessions, move one session, or put in a substitute, and decide on
// facilitators' "can't facilitate" requests. A facilitator can only say they
// can't make one of their own sessions, which waits for an admin; fellows see
// nothing of it until then.

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isTime = (v: unknown) => typeof v === "string" && (v === "" || /^\d{1,2}:\d{2}$/.test(v));

type Roster = Awaited<ReturnType<typeof getRoster>>;

// A substitute from the facilitators, or a name typed in.
function substitute(roster: Roster, body: Record<string, unknown>) {
  const subId = isRecordId(body.subId) && roster.facilitators.some((f) => f.id === body.subId) ? body.subId : "";
  const subName = subId ? "" : text(body.subName, 200).trim();
  return { subId, subName, label: subName || roster.facilitators.find((f) => f.id === subId)?.name || "" };
}

export const POST = withViewer(
  async (viewer, body) => {
    const roster = await getRoster();
    const admin = viewer.account.role === "admin";
    const by = admin ? viewer.account.email : viewer.person.name;
    const note = text(body.note, 2000).trim();
    const cohort = roster.cohorts.find((c) => c.id === body.cohort);
    const week = int(body.week, 1, 6);
    let fields: Fields;

    if (body.kind === "Can't facilitate") {
      if (admin) return fail(400, "That's for facilitators.");
      if (!cohort || week === null || !viewer.cohorts.some((c) => c.id === cohort.id)) return fail(400, "Pick one of your sessions.");
      const sub = substitute(roster, body);
      fields = {
        [F.changes.name]: `${viewer.person.name} can't facilitate ${cohort.label}, week ${week}`,
        [F.changes.kind]: "Can't facilitate",
        [F.changes.cohorts]: [cohort.id],
        [F.changes.week]: week,
        [F.changes.facilitator]: [viewer.person.id],
        // A substitute they suggest, for an admin to confirm.
        ...(sub.subId && { [F.changes.substitute]: [sub.subId] }),
        [F.changes.substituteName]: sub.subName,
        [F.changes.status]: "Pending",
      };
    } else if (!admin) {
      return fail(403, "Only admins change the schedule.");
    } else if (body.kind === "No sessions") {
      if (!isDate(body.from)) return fail(400, "Pick the first date with no sessions.");
      const to = isDate(body.to) && body.to >= body.from ? body.to : body.from;
      const cohorts = (Array.isArray(body.cohorts) ? body.cohorts : []).filter((id): id is string => roster.cohorts.some((c) => c.id === id));
      const which = cohorts.length ? cohorts.map((id) => roster.cohorts.find((c) => c.id === id)!.label).join(", ") : "all cohorts";
      fields = {
        [F.changes.name]: `No sessions ${body.from}${to !== body.from ? ` to ${to}` : ""} (${which})`,
        [F.changes.kind]: "No sessions",
        [F.changes.cohorts]: cohorts,
        [F.changes.from]: body.from,
        [F.changes.to]: to,
        [F.changes.status]: "Approved",
      };
    } else if (body.kind === "Moved") {
      if (!cohort || week === null) return fail(400, "Pick a session.");
      if (!isDate(body.newDate)) return fail(400, "Pick the new date.");
      if (!isTime(body.start ?? "") || !isTime(body.end ?? "")) return fail(400, "Times look like 18:00.");
      fields = {
        [F.changes.name]: `${cohort.label} week ${week} moved to ${body.newDate}`,
        [F.changes.kind]: "Moved",
        [F.changes.cohorts]: [cohort.id],
        [F.changes.week]: week,
        [F.changes.newDate]: body.newDate,
        [F.changes.start]: typeof body.start === "string" ? body.start : "",
        [F.changes.end]: typeof body.end === "string" ? body.end : "",
        [F.changes.status]: "Approved",
      };
    } else if (body.kind === "Substitute") {
      if (!cohort || week === null) return fail(400, "Pick a session.");
      const sub = substitute(roster, body);
      if (!sub.label) return fail(400, "Pick a facilitator or type a name.");
      fields = {
        [F.changes.name]: `${sub.label} subs for ${cohort.label}, week ${week}`,
        [F.changes.kind]: "Substitute",
        [F.changes.cohorts]: [cohort.id],
        [F.changes.week]: week,
        ...(sub.subId && { [F.changes.substitute]: [sub.subId] }),
        [F.changes.substituteName]: sub.subName,
        [F.changes.status]: "Approved",
      };
    } else {
      return fail(400, "Unknown change.");
    }
    await create(T.changes, [{ ...fields, [F.changes.note]: note, [F.changes.createdBy]: by }], { typecast: true });
    await expire("schedule");
    return NextResponse.json({ ok: true });
  },
  { role: ["admin", "facilitator"] },
);

// An admin settles a facilitator's request: a substitute, a move, or no.
export const PATCH = withViewer(
  async (viewer, body) => {
    const r = (await getChanges()).find((c) => c.id === body.id && c.kind === "Can't facilitate" && c.status === "Pending");
    if (!r) return fail(404, "That request was already decided.");
    const roster = await getRoster();
    const cohort = roster.cohorts.find((c) => c.id === r.cohortIds[0]);
    const by = viewer.account.email;
    if (body.decision === "decline") {
      await update(T.changes, [{ id: r.id, fields: { [F.changes.status]: "Declined" } }], { typecast: true });
    } else if (body.decision === "substitute" || body.decision === "move") {
      if (!cohort) return fail(404, "That cohort is gone.");
      let fields: Fields;
      if (body.decision === "substitute") {
        const sub = substitute(roster, body);
        if (!sub.label) return fail(400, "Pick a facilitator or type a name.");
        fields = {
          [F.changes.kind]: "Substitute",
          [F.changes.name]: `${sub.label} subs for ${cohort.label}, week ${r.week}`,
          ...(sub.subId && { [F.changes.substitute]: [sub.subId] }),
          [F.changes.substituteName]: sub.subName,
        };
      } else {
        if (!isDate(body.newDate)) return fail(400, "Pick the new date.");
        if (!isTime(body.start ?? "") || !isTime(body.end ?? "")) return fail(400, "Times look like 18:00.");
        fields = {
          [F.changes.kind]: "Moved",
          [F.changes.name]: `${cohort.label} week ${r.week} moved to ${body.newDate}`,
          [F.changes.newDate]: body.newDate,
          [F.changes.start]: typeof body.start === "string" ? body.start : "",
          [F.changes.end]: typeof body.end === "string" ? body.end : "",
        };
      }
      await create(
        T.changes,
        [{ ...fields, [F.changes.cohorts]: [cohort.id], [F.changes.week]: r.week, [F.changes.status]: "Approved", [F.changes.createdBy]: by }],
        { typecast: true },
      );
      await update(T.changes, [{ id: r.id, fields: { [F.changes.status]: "Approved" } }], { typecast: true });
    } else {
      return fail(400, "Pick what to do.");
    }
    await expire("schedule");
    return NextResponse.json({ ok: true });
  },
  { role: "admin" },
);

// An admin takes a change back out, and that session goes back to normal.
export const DELETE = withViewer(
  async (_viewer, body) => {
    if (!isRecordId(body.id) || !(await getChanges()).some((c) => c.id === body.id)) return fail(404, "That change is already gone.");
    await remove(T.changes, [body.id]);
    await expire("schedule");
    return NextResponse.json({ ok: true });
  },
  { role: "admin" },
);
