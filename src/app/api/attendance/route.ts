import { NextResponse } from "next/server";
import { fail, int, withViewer } from "@/lib/api";
import { expire, isRecordId, remove, update, upsert } from "@/lib/airtable";
import { getRoster, getVisits, type Viewer } from "@/lib/data";
import { ATTENDANCE, ATTENDANCE_FIELDS, F, T, VISITED, type AttendanceStatus } from "@/lib/schema";

// Attendance is written to the fellow's own "Week N attendance" column. A
// fellow from another cohort is added as a visitor: a Cohort Visits row says
// where they went, and their own column reads "Attended different cohort".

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

// Add a visiting fellow for one week.
export const POST = withViewer(
  async (viewer, body) => {
    const t = await target(viewer, body);
    if (!t) return fail(400, "Pick a fellow to add.");
    if (t.fellow.cohortIds.includes(t.cohort.id)) return fail(409, `${t.fellow.name} is already in this cohort.`);
    await upsert(T.visits, F.visits.key, [
      {
        [F.visits.key]: visitKey(t.cohort.id, t.week, t.fellow.id),
        [F.visits.name]: `Week ${t.week} · ${t.fellow.name} at ${t.cohort.label}`,
        [F.visits.fellow]: [t.fellow.id],
        [F.visits.cohort]: [t.cohort.id],
        [F.visits.week]: t.week,
        [F.visits.addedBy]: viewer.person.name,
      },
    ]);
    await update(T.fellows, [{ id: t.fellow.id, fields: { [ATTENDANCE_FIELDS[t.week]]: VISITED satisfies AttendanceStatus } }]);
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
