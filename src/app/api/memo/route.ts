import { NextResponse } from "next/server";
import { fail, int, text, withViewer } from "@/lib/api";
import { expire, upsert } from "@/lib/airtable";
import { memoKey } from "@/lib/data";
import { F, T } from "@/lib/schema";

// A facilitator's memo to their cohort for one week. Empty clears it.
export const PUT = withViewer(
  async (viewer, body) => {
    const cohort = viewer.cohorts.find((c) => c.id === body.cohort);
    const week = int(body.week, 0, 6);
    if (!cohort) return fail(403, "That isn't your cohort.");
    if (week === null) return fail(400, "Unknown week.");
    await upsert(T.memos, F.memos.key, [
      {
        [F.memos.key]: memoKey(cohort.id, week),
        [F.memos.name]: `Week ${week} · ${cohort.label}`,
        [F.memos.cohort]: [cohort.id],
        [F.memos.week]: week,
        [F.memos.memo]: text(body.memo, 20000).trim(),
        [F.memos.facilitator]: [viewer.person.id],
      },
    ]);
    await expire("memos");
    return NextResponse.json({ ok: true });
  },
  { role: "facilitator" },
);
