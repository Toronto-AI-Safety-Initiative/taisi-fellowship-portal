import { NextResponse } from "next/server";
import { fail, withViewer } from "@/lib/api";
import { expire, isRecordId, update } from "@/lib/airtable";
import { getRoster } from "@/lib/data";
import { F, T } from "@/lib/schema";

// Moves a fellow into a cohort, or out of all of them (cohort: null).
export const PATCH = withViewer(
  async (_viewer, body) => {
    const roster = await getRoster();
    if (!isRecordId(body.fellow) || !roster.fellows.some((f) => f.id === body.fellow)) return fail(404, "Unknown fellow.");
    if (body.cohort !== null && !roster.cohorts.some((c) => c.id === body.cohort)) return fail(404, "Unknown cohort.");
    await update(T.fellows, [{ id: body.fellow, fields: { [F.fellows.cohort]: body.cohort ? [body.cohort] : [] } }]);
    expire("roster");
    return NextResponse.json({ ok: true });
  },
  { role: "admin" },
);
