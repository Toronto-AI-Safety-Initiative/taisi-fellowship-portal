import { NextResponse } from "next/server";
import { fail, int, text, withViewer } from "@/lib/api";
import { formulaString, isRecordId, list, upsert, type Fields } from "@/lib/airtable";
import { getContent, liveContent, type Reading, type Viewer } from "@/lib/data";
import { F, T } from "@/lib/schema";

// A person's log for one reading lives in one Reading Logs row, upserted on
// "<person id>:<reading id>".

async function findReading(viewer: Viewer, readingId: unknown): Promise<Reading | Response> {
  if (viewer.account.role === "admin") return fail(403, "Admins don't log readings.");
  if (!isRecordId(readingId)) return fail(400, "Unknown reading.");
  // A reading can be live, in the draft, or both.
  const content = await getContent();
  const reading = [...liveContent(content, true).readings, ...content.readings].find((r) => r.id === readingId);
  return reading ?? fail(404, "That reading is no longer listed.");
}

const keyOf = (viewer: Viewer, reading: Reading) => `${viewer.person.id}:${reading.id}`;

// The answers to the quick "How long did this reading take?" question.
const ESTIMATES = ["Less", "About", "More"];

function save(viewer: Viewer, reading: Reading, fields: Fields) {
  const person = viewer.person;
  return upsert(T.readingLogs, F.readingLogs.key, [
    {
      [F.readingLogs.key]: keyOf(viewer, reading),
      [F.readingLogs.name]: `${person.name} · ${reading.title}`,
      [viewer.account.role === "fellow" ? F.readingLogs.fellow : F.readingLogs.facilitator]: [person.id],
      [F.readingLogs.reading]: [reading.id],
      ...fields,
    },
  ]);
}

// Saves a fellow's or facilitator's rating, time and done state for one
// reading. The client always sends all three, so a cleared value is a
// cleared field. When the done state changes, the time is noted: when it was
// first and last marked read, and when it was last unmarked.
export const PUT = withViewer(async (viewer, body) => {
  const reading = await findReading(viewer, body.reading);
  if (reading instanceof Response) return reading;

  const rating = body.rating === null ? null : int(body.rating, 1, 5);
  const minutes = body.minutes === null ? null : int(body.minutes, 0, 1440);
  if (rating === null && body.rating !== null) return fail(400, "Ratings go from 1 to 5.");
  if (minutes === null && body.minutes !== null) return fail(400, "Enter the time in whole minutes.");

  const [before] = await list(T.readingLogs, {
    fields: [F.readingLogs.done, F.readingLogs.firstRead],
    filter: `{Key} = ${formulaString(keyOf(viewer, reading))}`,
    cache: "none",
  });
  const done = body.done === true;
  const wasDone = before?.fields[F.readingLogs.done] === true;
  const now = new Date().toISOString();
  const times: Fields = {};
  if (done && !wasDone) {
    times[F.readingLogs.lastRead] = now;
    if (!before?.fields[F.readingLogs.firstRead]) times[F.readingLogs.firstRead] = now;
  }
  if (!done && wasDone) times[F.readingLogs.lastUnread] = now;

  await save(viewer, reading, { [F.readingLogs.rating]: rating, [F.readingLogs.minutes]: minutes, [F.readingLogs.done]: done, ...times });
  return NextResponse.json({ ok: true });
});

// From the ⋯ menu: flag (or unflag) a problem with the reading, or send
// feedback on it. Only what's sent is changed.
export const PATCH = withViewer(async (viewer, body) => {
  const reading = await findReading(viewer, body.reading);
  if (reading instanceof Response) return reading;
  const fields: Fields = {};
  if ("problem" in body) fields[F.readingLogs.problem] = body.problem === true;
  if ("feedback" in body) {
    const scale = (v: unknown) => (v === null ? null : int(v, 1, 5));
    const agree = scale(body.agree);
    const understanding = scale(body.understanding);
    if ((agree === null && body.agree !== null) || (understanding === null && body.understanding !== null)) return fail(400, "Pick from 1 to 5.");
    Object.assign(fields, {
      [F.readingLogs.feedback]: text(body.feedback, 5000).trim(),
      [F.readingLogs.agree]: agree,
      [F.readingLogs.understanding]: understanding,
    });
  }
  if ("estimate" in body) {
    if (!ESTIMATES.includes(body.estimate as string)) return fail(400, "Pick less, about or more.");
    fields[F.readingLogs.estimate] = body.estimate as string;
  }
  if (!Object.keys(fields).length) return fail(400, "Nothing to save.");
  await save(viewer, reading, fields);
  return NextResponse.json({ ok: true });
});
