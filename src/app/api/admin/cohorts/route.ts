import { NextResponse } from "next/server";
import { fail, int, link, text, withViewer } from "@/lib/api";
import { create, expire, isRecordId, update, type Fields } from "@/lib/airtable";
import { getRoster } from "@/lib/data";
import { F, T, WEEKDAYS } from "@/lib/schema";

// Adds a cohort with just a name; the rest is filled in on its card.
export const POST = withViewer(
  async (_viewer, body) => {
    const name = text(body.name, 100).trim();
    if (!name) return fail(400, "Give the cohort a name.");
    await create(T.cohorts, [{ [F.cohorts.groupName]: name, [F.cohorts.currentWeek]: "Week 1" }], { typecast: true });
    await expire("roster");
    return NextResponse.json({ ok: true });
  },
  { role: "admin" },
);

const hhmm = (v: unknown) => (typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : "");
const date = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

// Saves a cohort's details. Only the fields sent are changed, so the doc
// link can be set on its own from the cohort tiles.
export const PATCH = withViewer(
  async (_viewer, body) => {
    const roster = await getRoster();
    if (!isRecordId(body.id) || !roster.cohorts.some((c) => c.id === body.id)) return fail(404, "Unknown cohort.");
    const has = (key: string) => key in body;
    const fields: Fields = {};

    if (has("currentWeek")) {
      const week = int(body.currentWeek, 0, 6);
      if (week === null) return fail(400, "Pick the current week.");
      fields[F.cohorts.currentWeek] = `Week ${week}`;
    }
    if (has("sessionDoc")) {
      const doc = link(body.sessionDoc);
      if (doc === null) return fail(400, "The doc link doesn't look right. Paste the full https:// link.");
      fields[F.cohorts.sessionDoc] = doc || null;
    }
    if (has("facilitators")) {
      const facilitators = Array.isArray(body.facilitators) ? body.facilitators : [];
      if (!facilitators.every((id) => roster.facilitators.some((f) => f.id === id))) return fail(400, "Unknown facilitator.");
      fields[F.cohorts.facilitators] = facilitators;
    }
    if (has("groupName")) fields[F.cohorts.groupName] = text(body.groupName, 100).trim();
    if (has("location")) fields[F.cohorts.location] = text(body.location, 200).trim();
    if (has("address")) fields[F.cohorts.address] = text(body.address, 300).trim();
    if (has("format")) fields[F.cohorts.format] = body.format === "Online" || body.format === "In-Person" ? body.format : null;
    if (has("meetingDay")) fields[F.cohorts.meetingDay] = WEEKDAYS.find((d) => d === body.meetingDay) ?? null;
    if (has("startTime")) fields[F.cohorts.startTime] = hhmm(body.startTime);
    if (has("endTime")) fields[F.cohorts.endTime] = hhmm(body.endTime);
    if (has("firstMeeting")) fields[F.cohorts.firstMeeting] = date(body.firstMeeting);
    if (has("lastMeeting")) fields[F.cohorts.lastMeeting] = date(body.lastMeeting);

    if (Object.keys(fields).length) await update(T.cohorts, [{ id: body.id, fields }], { typecast: true });
    await expire("roster");
    return NextResponse.json({ ok: true });
  },
  { role: "admin" },
);
