import { NextResponse } from "next/server";
import { fail, int, withViewer } from "@/lib/api";
import { expire, update } from "@/lib/airtable";
import { getContent, type LiveWeek } from "@/lib/data";
import { CURRICULA, F, T } from "@/lib/schema";

// Publish: copy a week's draft text and readings into its Live field, which
// is what fellows and facilitators see. Unpublish: clear it, hiding the week
// from fellows. `tracks` limits the copy to some application tracks (none
// means every track). Nothing changes on anyone's dashboard until one of these.
export const POST = withViewer(
  async (_viewer, body) => {
    const number = int(body.week, 0, 6);
    if (number === null) return fail(400, "Unknown week.");
    const content = await getContent();
    const week = content.weeks.find((w) => w.number === number);
    if (!week) return fail(404, "Save the week before publishing it.");

    if (body.action === "unpublish") {
      await update(T.weeks, [{ id: week.id, fields: { [F.weeks.live]: "", [F.weeks.published]: false } }]);
    } else {
      const known: string[] = CURRICULA.map((c) => c.track);
      const tracks = Array.isArray(body.tracks) ? body.tracks.filter((t): t is string => typeof t === "string" && known.includes(t)) : [];
      const live: LiveWeek = {
        title: week.title,
        goals: week.goals,
        govTitle: week.govTitle,
        govGoals: week.govGoals,
        nextWeek: week.nextWeek,
        govNextWeek: week.govNextWeek,
        guide: week.guide,
        readings: content.readings.filter((r) => r.week === number),
        ...(tracks.length && tracks.length < known.length ? { tracks } : {}),
      };
      await update(T.weeks, [
        {
          id: week.id,
          fields: { [F.weeks.live]: JSON.stringify(live), [F.weeks.published]: true, [F.weeks.publishedAt]: new Date().toISOString() },
        },
      ]);
    }
    await expire("content");
    return NextResponse.json({ ok: true });
  },
  { role: "admin" },
);
