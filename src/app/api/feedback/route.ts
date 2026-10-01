import { NextResponse } from "next/server";
import { fail, int, text, withViewer } from "@/lib/api";
import { create, expire, update } from "@/lib/airtable";
import type { Fellow } from "@/lib/data";
import { F, FACILITATOR_PREP_TIMES, FELLOW_PREP_TIMES, T } from "@/lib/schema";

// The three forms: a fellow's end-of-session feedback, anonymous feedback,
// and a facilitator's session report. Each writes one row to its existing
// table in the base. Week choices are written as "Week N" with typecast, so
// a week the select doesn't have yet is added rather than rejected.

export const POST = withViewer(async (viewer, body) => {
  const role = viewer.account.role;
  const kind = body.kind;
  const week = int(body.week, 0, 6);
  const cohort = viewer.cohorts.find((c) => c.id === body.cohort) || viewer.cohorts[0];

  if (kind === "anonymous") {
    const message = text(body.message).trim();
    if (!message) return fail(400, "Write something first.");
    // Nothing about the sender is stored: no name, cohort, or time beyond
    // the row's own creation time.
    await create(T.anonymousFeedback, [{ [F.anonymousFeedback.name]: "Portal", [F.anonymousFeedback.notes]: message }]);
    return NextResponse.json({ ok: true });
  }

  if (week === null) return fail(400, "Pick a week.");

  if (kind === "session" && role === "fellow") {
    const overall = int(body.overall, 1, 10);
    if (overall === null) return fail(400, "Rate the session overall.");
    const facilitation = int(body.facilitation, 1, 10);
    const food = int(body.food, 1, 5);
    if (facilitation === null) return fail(400, "Rate the facilitation.");
    if (food === null) return fail(400, "Rate the food.");
    const prep = FELLOW_PREP_TIMES.includes(String(body.prepTime)) ? String(body.prepTime) : undefined;
    await create(
      T.sessionFeedback,
      [
        {
          [F.sessionFeedback.date]: new Date().toISOString(),
          [F.sessionFeedback.week]: `Week ${week}`,
          [F.sessionFeedback.overall]: overall,
          [F.sessionFeedback.facilitation]: facilitation,
          [F.sessionFeedback.facilitatorBetter]: text(body.facilitatorBetter).trim(),
          [F.sessionFeedback.facilitatorWell]: text(body.facilitatorWell).trim(),
          [F.sessionFeedback.poorTopic]: text(body.poorTopic).trim(),
          [F.sessionFeedback.grasped]: text(body.grasped).trim(),
          [F.sessionFeedback.diveDeeper]: text(body.diveDeeper).trim(),
          [F.sessionFeedback.food]: food,
          [F.sessionFeedback.workedWell]: text(body.workedWell).trim(),
          [F.sessionFeedback.notSoWell]: text(body.notSoWell).trim(),
          [F.sessionFeedback.suggestions]: text(body.suggestions).trim(),
          [F.sessionFeedback.comments]: text(body.comments).trim(),
          [F.sessionFeedback.prepTime]: prep,
          [F.sessionFeedback.name]: body.includeName === true ? viewer.person.name : "",
          [F.sessionFeedback.cohort]: cohort ? [cohort.id] : [],
        },
      ],
      { typecast: true },
    );
    expire("session-feedback");
    // Marks that they gave feedback this week, for the checkmark on the
    // button. The feedback row itself stays unlinked to them.
    const fellow = viewer.person as Fellow;
    if (week >= 1 && !fellow.feedbackWeeks.includes(week)) {
      const weeks = [...fellow.feedbackWeeks, week].sort((a, b) => a - b).map((n) => `Week ${n}`);
      await update(T.fellows, [{ id: fellow.id, fields: { [F.fellows.feedbackGiven]: weeks } }], { typecast: true });
      expire("roster");
    }
    return NextResponse.json({ ok: true });
  }

  if (kind === "report" && role === "facilitator") {
    if (!cohort) return fail(400, "Pick a cohort.");
    const overall = int(body.overall, 1, 10);
    if (overall === null) return fail(400, "Rate the session overall.");
    const food = int(body.food, 1, 5);
    if (food === null) return fail(400, "Rate the food.");
    const prep = FACILITATOR_PREP_TIMES.includes(String(body.prepTime)) ? String(body.prepTime) : undefined;
    await create(
      T.facilitatorReport,
      [
        {
          [F.facilitatorReport.name]: viewer.person.name,
          [F.facilitatorReport.cohort]: [cohort.id],
          [F.facilitatorReport.week]: `Week ${week}`,
          [F.facilitatorReport.overall]: overall,
          [F.facilitatorReport.food]: food,
          [F.facilitatorReport.comments]: text(body.comments).trim(),
          [F.facilitatorReport.guide]: text(body.guide).trim(),
          [F.facilitatorReport.support]: text(body.support).trim(),
          [F.facilitatorReport.anythingElse]: text(body.anythingElse).trim(),
          [F.facilitatorReport.poorTopic]: text(body.poorTopic).trim(),
          [F.facilitatorReport.grasped]: text(body.grasped).trim(),
          [F.facilitatorReport.prepTime]: prep,
        },
      ],
      { typecast: true },
    );
    expire("reports");
    return NextResponse.json({ ok: true });
  }

  return fail(400, "Unknown form.");
});
