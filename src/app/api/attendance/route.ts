import { NextResponse } from "next/server";
import { fail, int, withViewer } from "@/lib/api";
import { expire, isRecordId, remove, update, upsert } from "@/lib/airtable";
import { getRoster, getVisits, type Viewer } from "@/lib/data";
import { ATTENDANCE, ATTENDANCE_FIELDS, F, T, VISITED, type AttendanceStatus } from "@/lib/schema";

// Attendance is written to the fellow's own "Week N attendance" column. A
// fellow from another cohort is added as a visitor: a Cohort Visits row says
// where they went, and their own column reads "Attended different cohort".
// An admin can also move a fellow to another cohort for one week ahead of
// time: the row is marked Planned, and their own column is left alone until
// the host facilitator marks them as having come.

async function target(viewer: Viewer, body: Record<string, unknown>) {
  const cohort = viewer.cohorts.find((c) => c.id === body.cohort);
  const week = int(body.week, 1, 6);
  if (!cohort || week === null || !isRecordId(body.fellow)) return null;
  const fellow = (await getRoster()).fellows.find((f) => f.id === body.fellow);
  return fellow ? { cohort, week, fellow } : null;
}

const visitKey = (cohortId: string, week: number, fellowId: string) => `${cohortId}:${week}:${fellowId}`;

// Mark one fellow.
export const PUT = withViewer(
  async (viewer, body) => {
    const t = await target(viewer, body);
    if (!t) return fail(400, "Pick a fellow in your cohort.");
    const status = body.status === null ? null : ATTENDANCE.find((s) => s === body.status);
    if (status === undefined) return fail(400, "Unknown attendance status.");

    // Visitors keep "Attended different cohort" in their own column, so only
    // the cohort's own fellows are marked here.
    if (!t.fellow.cohortIds.includes(t.cohort.id)) return fail(403, "That fellow isn't in this cohort.");

    await update(T.fellows, [{ id: t.fellow.id, fields: { [ATTENDANCE_FIELDS[t.week]]: status } }]);
    expire("roster");
    return NextResponse.json({ ok: true });
  },
  { role: ["facilitator", "admin"] },
);

// Add a visiting fellow for one week. `planned` (admins only) moves them
// there ahead of the session, replacing any other move for that week.
export const POST = withViewer(
  async (viewer, body) => {
    const t = await target(viewer, body);
    if (!t) return fail(400, "Pick a fellow to add.");
    if (t.fellow.cohortIds.includes(t.cohort.id)) return fail(409, `${t.fellow.name} is already in this cohort.`);
    const planned = body.planned === true;
    if (planned && viewer.account.role !== "admin") return fail(403, "Only admins can move a fellow ahead of time.");
    if (planned) {
      const others = (await getVisits()).filter((v) => v.fellowId === t.fellow.id && v.week === t.week && v.cohortId !== t.cohort.id);
      await remove(T.visits, others.map((v) => v.id));
    }
    await upsert(T.visits, F.visits.key, [
      {
        [F.visits.key]: visitKey(t.cohort.id, t.week, t.fellow.id),
        [F.visits.name]: `Week ${t.week} · ${t.fellow.name} at ${t.cohort.label}`,
        [F.visits.fellow]: [t.fellow.id],
        [F.visits.cohort]: [t.cohort.id],
        [F.visits.week]: t.week,
        [F.visits.addedBy]: viewer.person.name,
        [F.visits.planned]: planned,
      },
    ]);
    if (!planned) await update(T.fellows, [{ id: t.fellow.id, fields: { [ATTENDANCE_FIELDS[t.week]]: VISITED satisfies AttendanceStatus } }]);
    expire("visits", "roster");
    return NextResponse.json({ ok: true });
  },
  { role: ["facilitator", "admin"] },
);

// The host marks a fellow who was moved here as having come (or not).
export const PATCH = withViewer(
  async (viewer, body) => {
    const t = await target(viewer, body);
    if (!t) return fail(400, "Pick a visitor.");
    const rows = (await getVisits()).filter((v) => v.cohortId === t.cohort.id && v.week === t.week && v.fellowId === t.fellow.id);
    if (!rows.length) return fail(404, `${t.fellow.name} isn't down to visit this week.`);
    const came = body.came === true;
    await update(T.visits, rows.map((v) => ({ id: v.id, fields: { [F.visits.planned]: !came } })));
    if (came || t.fellow.attendance[t.week] === VISITED) {
      await update(T.fellows, [{ id: t.fellow.id, fields: { [ATTENDANCE_FIELDS[t.week]]: came ? VISITED : null } }]);
    }
    expire("visits", "roster");
    return NextResponse.json({ ok: true });
  },
  { role: ["facilitator", "admin"] },
);

// Remove a visitor added by mistake.
export const DELETE = withViewer(
  async (viewer, body) => {
    const t = await target(viewer, body);
    if (!t) return fail(400, "Pick a visitor to remove.");
    const rows = (await getVisits()).filter((v) => v.cohortId === t.cohort.id && v.week === t.week && v.fellowId === t.fellow.id);
    await remove(T.visits, rows.map((v) => v.id));
    if (t.fellow.attendance[t.week] === VISITED) {
      await update(T.fellows, [{ id: t.fellow.id, fields: { [ATTENDANCE_FIELDS[t.week]]: null } }]);
    }
    expire("visits", "roster");
    return NextResponse.json({ ok: true });
  },
  { role: ["facilitator", "admin"] },
);
