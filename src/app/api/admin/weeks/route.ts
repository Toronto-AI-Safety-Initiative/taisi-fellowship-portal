import { NextResponse } from "next/server";
import { fail, int, text, withViewer } from "@/lib/api";
import { create, expire, update } from "@/lib/airtable";
import { getContent } from "@/lib/data";
import { F, T } from "@/lib/schema";

// Saves a week's draft title, intro and facilitator guide, creating the
// week's row the first time. Fellows see it once an admin publishes.
export const PUT = withViewer(
  async (_viewer, body) => {
    const number = int(body.number, 0, 6);
    if (number === null) return fail(400, "Unknown week.");
    const fields = {
      [F.weeks.title]: text(body.title, 200).trim(),
      [F.weeks.goals]: text(body.goals, 50000),
      [F.weeks.govTitle]: text(body.govTitle, 200).trim(),
      [F.weeks.govGoals]: text(body.govGoals, 50000),
      [F.weeks.nextWeek]: text(body.nextWeek, 50000),
      [F.weeks.govNextWeek]: text(body.govNextWeek, 50000),
      [F.weeks.guide]: text(body.guide, 100000),
    };
    const week = (await getContent()).weeks.find((w) => w.number === number);
    if (week) await update(T.weeks, [{ id: week.id, fields }]);
    else await create(T.weeks, [{ [F.weeks.number]: number, [F.weeks.name]: `Week ${number}`, ...fields }]);
    await expire("content");
    return NextResponse.json({ ok: true });
  },
  { role: "admin" },
);
