import { NextResponse } from "next/server";
import { fail, withViewer } from "@/lib/api";
import { expire, upsert, type Fields } from "@/lib/airtable";
import { surveyWeeks } from "@/lib/data";
import { SURVEY_PART, asked, clean, commentLines, missing, otherKey, rowKey, rowsOf, type Answers } from "@/lib/finalSurvey";
import { F, T } from "@/lib/schema";

// The fellowship part of a fellow's end of fellowship feedback (the week 6
// session part goes through /api/feedback like any other week's). One row
// per fellow in End of Fellowship Survey; sending again rewrites it.
export const POST = withViewer(
  async (viewer, body) => {
    const answers = body.answers && typeof body.answers === "object" && !Array.isArray(body.answers) ? (body.answers as Answers) : null;
    if (!answers) return fail(400, "Something was wrong with that request.");
    const cohort = viewer.cohorts[0];
    const track = cohort?.track ?? "";
    const weeks = await surveyWeeks(track, cohort?.id ?? "");
    const gaps = missing(SURVEY_PART, answers, weeks);
    if (gaps.length) return fail(400, `Answer every starred question. ${gaps.length === 1 ? "1 is" : `${gaps.length} are`} left.`);

    const A = F.finalSurvey.answers;
    const fields: Fields = {
      [F.finalSurvey.name]: viewer.person.name,
      [F.finalSurvey.key]: viewer.person.id,
      [F.finalSurvey.fellow]: [viewer.person.id],
      [F.finalSurvey.cohort]: cohort ? [cohort.id] : [],
      [F.finalSurvey.track]: track,
      [F.finalSurvey.sentAt]: new Date().toISOString(),
      [F.finalSurvey.comments]: commentLines(SURVEY_PART, answers, weeks),
    };
    for (const q of SURVEY_PART.flatMap((s) => s.questions)) {
      const on = asked(q, answers);
      if (q.kind === "grid" || q.kind === "readings") {
        for (const r of rowsOf(q, weeks)) {
          const field = A[rowKey(q, r)];
          if (field) fields[field] = on ? clean({ kind: "scale", id: "", text: "", labels: q.labels }, answers[rowKey(q, r)]) : null;
        }
        continue;
      }
      const field = A[q.id];
      if (!field) continue;
      const value = on ? clean(q, answers[q.id]) : null;
      fields[field] = value;
      // The free-text "Other", kept only while its choice is picked.
      if (q.kind === "multi" && q.other && A[otherKey(q)]) {
        const other = answers[otherKey(q)];
        const kept = !q.otherWhen || (Array.isArray(value) && value.includes(q.otherWhen));
        fields[A[otherKey(q)]] = kept && typeof other === "string" ? other.trim().slice(0, 2000) : "";
      }
    }
    await upsert(T.finalSurvey, F.finalSurvey.key, [fields]);
    await expire("final-survey");
    return NextResponse.json({ ok: true });
  },
  { role: "fellow" },
);
