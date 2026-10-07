import { NextResponse } from "next/server";
import { fail, text, withViewer } from "@/lib/api";
import { expire, isRecordId, update } from "@/lib/airtable";
import { getRoster } from "@/lib/data";
import { F, FELLOW_STATUSES, T } from "@/lib/schema";

// Moves a fellow into a cohort, or out of all of them (cohort: null), or
// sets whether they've dropped out or declined (status: "" for neither),
// with an optional reason, which is cleared when they're back in.
export const PATCH = withViewer(
  async (_viewer, body) => {
    const roster = await getRoster();
    if (!isRecordId(body.fellow) || !roster.fellows.some((f) => f.id === body.fellow)) return fail(404, "Unknown fellow.");
    if ("status" in body) {
      if (body.status !== "" && !FELLOW_STATUSES.includes(body.status as (typeof FELLOW_STATUSES)[number])) return fail(400, "Unknown status.");
      const reason = body.status ? text(body.reason, 2000).trim() : "";
      await update(T.fellows, [{ id: body.fellow, fields: { [F.fellows.status]: body.status || null, [F.fellows.statusReason]: reason } }], { typecast: true });
      await expire("roster");
      return NextResponse.json({ ok: true });
    }
    if (body.cohort !== null && !roster.cohorts.some((c) => c.id === body.cohort)) return fail(404, "Unknown cohort.");
    await update(T.fellows, [{ id: body.fellow, fields: { [F.fellows.cohort]: body.cohort ? [body.cohort] : [] } }]);
    await expire("roster");
    return NextResponse.json({ ok: true });
  },
  { role: "admin" },
);
