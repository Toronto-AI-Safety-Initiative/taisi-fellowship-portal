import { NextResponse } from "next/server";
import { fail, int, withViewer } from "@/lib/api";
import { isRecordId, upsert } from "@/lib/airtable";
import { getContent, liveContent } from "@/lib/data";
import { F, T } from "@/lib/schema";

// Saves a fellow's or facilitator's rating, time and done state for one
// reading. The client always sends all three, so a cleared value is a
// cleared field.
export const PUT = withViewer(async (viewer, body) => {
  const role = viewer.account.role;
  if (role === "admin") return fail(403, "Admins don't log readings.");
  const readingId = body.reading;
  if (!isRecordId(readingId)) return fail(400, "Unknown reading.");
  // A reading can be live, in the draft, or both.
  const content = await getContent();
  const reading = [...liveContent(content, true).readings, ...content.readings].find((r) => r.id === readingId);
  if (!reading) return fail(404, "That reading is no longer listed.");

  const rating = body.rating === null ? null : int(body.rating, 1, 5);
  const minutes = body.minutes === null ? null : int(body.minutes, 0, 1440);
  if (rating === null && body.rating !== null) return fail(400, "Ratings go from 1 to 5.");
  if (minutes === null && body.minutes !== null) return fail(400, "Enter the time in whole minutes.");

  const person = viewer.person;
  await upsert(T.readingLogs, F.readingLogs.key, [
    {
      [F.readingLogs.key]: `${person.id}:${reading.id}`,
      [F.readingLogs.name]: `${person.name} · ${reading.title}`,
      [role === "fellow" ? F.readingLogs.fellow : F.readingLogs.facilitator]: [person.id],
      [F.readingLogs.reading]: [reading.id],
      [F.readingLogs.rating]: rating,
      [F.readingLogs.minutes]: minutes,
      [F.readingLogs.done]: body.done === true,
    },
  ]);
  return NextResponse.json({ ok: true });
});
