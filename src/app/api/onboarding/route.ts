import { NextResponse } from "next/server";
import { fail, int, text, withViewer } from "@/lib/api";
import { create, expire, update } from "@/lib/airtable";
import type { Fellow } from "@/lib/data";
import { F, SURVEY0_CARE, T } from "@/lib/schema";

// The fellow's "Get started" checklist: their Discord ID, and survey 0.
export const POST = withViewer(
  async (viewer, body) => {
    const fellow = viewer.person as Fellow;

    if (body.kind === "discord") {
      const id = text(body.discord, 60).trim().replace(/^@/, "");
      if (!id || /\s/.test(id)) return fail(400, "Enter your Discord username, without spaces.");
      await update(T.fellows, [{ id: fellow.id, fields: { [F.fellows.discord]: id } }]);
      expire("roster");
      return NextResponse.json({ ok: true });
    }

    if (body.kind === "survey0") {
      if (fellow.survey0Done) return fail(409, "You've already filled this in.");
      const care = SURVEY0_CARE.find((c) => c.value === body.care);
      const career = int(body.career, 1, 10);
      if (!care || career === null) return fail(400, "Answer both questions.");
      const cohort = viewer.cohorts[0];
      await create(T.survey0, [
        {
          [F.survey0.name]: fellow.name,
          [F.survey0.fellow]: [fellow.id],
          [F.survey0.cohort]: cohort ? [cohort.id] : [],
          [F.survey0.care]: care.value,
          [F.survey0.career]: career,
          [F.survey0.date]: new Date().toISOString().slice(0, 10),
        },
      ]);
      expire("roster");
      return NextResponse.json({ ok: true });
    }

    return fail(400, "Unknown step.");
  },
  { role: "fellow" },
);
