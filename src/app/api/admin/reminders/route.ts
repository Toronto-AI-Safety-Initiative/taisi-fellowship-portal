import { NextResponse } from "next/server";
import { fail, link, text, withViewer } from "@/lib/api";
import { create, expire, isRecordId, remove } from "@/lib/airtable";
import { getReminders, getRoster } from "@/lib/data";
import { AUDIENCES, F, T } from "@/lib/schema";

// Sends a reminder to everyone's inbox, or to fellows, facilitators, or one
// cohort. It stays until each person marks it done or an admin deletes it.
export const POST = withViewer(
  async (_viewer, body) => {
    const title = text(body.title, 200).trim();
    const url = link(body.link);
    const audience = AUDIENCES.find((a) => a === body.audience);
    if (!title) return fail(400, "Give the reminder a title.");
    if (url === null) return fail(400, "That link doesn't look right. Paste the full https:// link.");
    if (!audience) return fail(400, "Pick who it's for.");
    if (body.cohort && !(await getRoster()).cohorts.some((c) => c.id === body.cohort)) return fail(400, "Unknown cohort.");
    await create(T.reminders, [
      {
        [F.reminders.title]: title,
        [F.reminders.message]: text(body.message, 5000).trim(),
        [F.reminders.link]: url || null,
        [F.reminders.audience]: audience,
        [F.reminders.cohort]: body.cohort ? [body.cohort] : [],
      },
    ], { typecast: true });
    await expire("reminders");
    return NextResponse.json({ ok: true });
  },
  { role: "admin" },
);

export const DELETE = withViewer(
  async (_viewer, body) => {
    if (!isRecordId(body.id) || !(await getReminders()).some((r) => r.id === body.id)) return fail(404, "That reminder is already gone.");
    await remove(T.reminders, [body.id]);
    await expire("reminders");
    return NextResponse.json({ ok: true });
  },
  { role: "admin" },
);
