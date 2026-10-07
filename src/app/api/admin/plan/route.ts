import { NextResponse } from "next/server";
import { withViewer } from "@/lib/api";
import { create, expire, remove, update, upsert, type Fields } from "@/lib/airtable";
import { getRoster } from "@/lib/data";
import { firstMeetingFor, lastMeetingFrom, planFromDraft, toHHMM } from "@/lib/plan";
import { F, PLAN_SETTING, T, WEEKDAYS } from "@/lib/schema";

// Fellows who dropped out or declined are left out of the plan, and
// finalizing leaves their cohort as it was.
const active = <R extends { fellows: { status: string }[] }>(roster: R): R => ({ ...roster, fellows: roster.fellows.filter((f) => !f.status) });

const saveDraft = (data: string) => upsert(T.settings, F.settings.name, [{ [F.settings.name]: PLAN_SETTING, [F.settings.data]: data }]);

// Autosaves the cohort planner's draft. `plan: null` throws it away, so the
// planner starts again from what's in Airtable.
export const PUT = withViewer(
  async (_viewer, body) => {
    if (body.plan === null) {
      await saveDraft("");
      return NextResponse.json({ ok: true });
    }
    const plan = planFromDraft(body.plan, active(await getRoster()));
    await saveDraft(JSON.stringify(plan));
    return NextResponse.json({ ok: true });
  },
  { role: "admin" },
);

// Finalizes the plan: creates the new cohorts, deletes removed ones, sets each cohort's facilitators
// meeting time, track and number, and moves fellows into their cohorts. Fellows left
// outside every cohort are taken out of theirs. Only what changed is written.
export const POST = withViewer(
  async (_viewer, body) => {
    const roster = active(await getRoster());
    const plan = planFromDraft(body.plan, roster);
    const time = (day: number | null, start: number | null): Fields =>
      day === null || start === null
        ? {}
        : { [F.cohorts.meetingDay]: WEEKDAYS[day], [F.cohorts.startTime]: toHHMM(start), [F.cohorts.endTime]: toHHMM(start + plan.length) };

    // First and last session dates, when the plan gives a first one.
    const dates = (g: (typeof plan.groups)[number]): Fields => {
      const first = firstMeetingFor(plan, g);
      return first ? { [F.cohorts.firstMeeting]: first, [F.cohorts.lastMeeting]: lastMeetingFrom(first) } : {};
    };
    const fresh = plan.groups.filter((g) => !g.cohortId && (g.fellowIds.length || g.facilitatorIds.length));
    // New cohorts meet where the existing ones do, until someone says otherwise.
    const place = roster.cohorts.find((c) => c.address || c.location);
    const created = await create(
      T.cohorts,
      fresh.map((g) => ({
        [F.cohorts.facilitators]: g.facilitatorIds,
        [F.cohorts.currentWeek]: "Week 1",
        [F.cohorts.track]: g.track || null,
        [F.cohorts.groupName]: g.number ? String(g.number) : "",
        ...(place && { [F.cohorts.location]: place.location, [F.cohorts.address]: place.address }),
        ...time(g.day, g.start),
        ...dates(g),
      })),
      { typecast: true },
    );
    fresh.forEach((g, i) => (g.cohortId = created[i].id));

    const cohortUpdates = plan.groups.flatMap((g) => {
      const c = roster.cohorts.find((x) => x.id === g.cohortId);
      if (!c) return [];
      const fields: Fields = { ...time(g.day, g.start) };
      if ([...g.facilitatorIds].sort().join() !== [...c.facilitatorIds].sort().join()) fields[F.cohorts.facilitators] = g.facilitatorIds;
      const same =
        fields[F.cohorts.meetingDay] === c.meeting.day && fields[F.cohorts.startTime] === c.meeting.start && fields[F.cohorts.endTime] === c.meeting.end;
      if (same) [F.cohorts.meetingDay, F.cohorts.startTime, F.cohorts.endTime].forEach((k) => delete fields[k]);
      if (g.track !== c.track) fields[F.cohorts.track] = g.track || null;
      if (g.number && String(g.number) !== c.groupName) fields[F.cohorts.groupName] = String(g.number);
      if (firstMeetingFor(plan, g) && firstMeetingFor(plan, g) !== c.meeting.first) Object.assign(fields, dates(g));
      return Object.keys(fields).length ? [{ id: c.id, fields }] : [];
    });
    await update(T.cohorts, cohortUpdates, { typecast: true });

    const target = new Map<string, string>();
    for (const g of plan.groups) for (const id of g.fellowIds) if (g.cohortId) target.set(id, g.cohortId);
    const moves = roster.fellows
      .filter((f) => (target.get(f.id) ?? "") !== (f.cohortIds[0] ?? ""))
      .map((f) => ({ id: f.id, fields: { [F.fellows.cohort]: target.has(f.id) ? [target.get(f.id)!] : [] } }));
    await update(T.fellows, moves);
    // Cohorts deleted in the planner. Their fellows were moved above.
    await remove(T.cohorts, plan.removed);

    await saveDraft("");
    await expire("roster");
    return NextResponse.json({ created: created.length, cohortsChanged: cohortUpdates.length, fellowsMoved: moves.length });
  },
  { role: "admin" },
);
