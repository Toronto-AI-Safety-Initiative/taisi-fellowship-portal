import { NextResponse } from "next/server";
import { fail, int, text, withViewer } from "@/lib/api";
import { create, expire, isRecordId, update } from "@/lib/airtable";
import { getRoster, getVisits, type Fellow } from "@/lib/data";
import { sendEmail } from "@/lib/email";
import { approve, approvePermanent, decline, dayDate, findLoop, getRequests, isOpen, markAbsent, type SessionRequest } from "@/lib/requests";
import { sessionDate, torontoToday } from "@/lib/schedule";
import { ATTENDANCE_FIELDS, F, T, type RequestKind } from "@/lib/schema";

// A fellow asks to miss a session, switch cohorts for it, or both. A switch
// waits for an admin unless it closes a loop of switches, which is approved
// at once. Asking again for the same week replaces the earlier request.
export const POST = withViewer(
  async (viewer, body) => {
    const fellow = viewer.person as Fellow;
    const home = viewer.cohorts[0];
    if (!home) return fail(400, "You aren't in a cohort yet.");

    // A permanent move: just the request, for an admin to decide.
    if (body.kind === "Permanent change") {
      const roster = await getRoster();
      const to = roster.cohorts.find((c) => c.id === body.to && c.id !== home.id);
      if (!to) return fail(400, "Pick the cohort you'd like to move to.");
      const earlier = (await getRequests()).filter((r) => r.fellowId === fellow.id && r.kind === "Permanent change" && isOpen(r));
      if (earlier.length) await update(T.requests, earlier.map((r) => ({ id: r.id, fields: { [F.requests.status]: "Withdrawn" } })), { typecast: true });
      await create(
        T.requests,
        [
          {
            [F.requests.name]: `${fellow.name} to ${to.label} permanently`,
            [F.requests.fellow]: [fellow.id],
            [F.requests.week]: 0,
            [F.requests.date]: torontoToday(),
            [F.requests.from]: [home.id],
            [F.requests.to]: [to.id],
            [F.requests.kind]: "Permanent change",
            [F.requests.status]: "Pending",
            [F.requests.reason]: text(body.reason, 2000).trim(),
          },
        ],
        { typecast: true },
      );
      await expire("requests");
      return NextResponse.json({ ok: true, status: "Pending", loop: 0 });
    }
    const week = int(body.week, 1, 6);
    // Every request is for a session they can't make, switching or not.
    const kind: RequestKind = "Can't make it";
    if (week === null) return fail(400, "Pick a session.");
    const today = torontoToday();
    const date = sessionDate(home.meeting.first, week);
    if (!date || date < today) return fail(400, "That session has already happened.");
    const roster = await getRoster();
    const to = body.to ? roster.cohorts.find((c) => c.id === body.to && c.id !== home.id) : undefined;
    if (body.to && !to) return fail(400, "Pick one of the other cohorts.");
    if (to && (sessionDate(to.meeting.first, week) ?? "") < today) return fail(400, "That cohort's session has already happened.");
    const reason = text(body.reason, 2000).trim();
    const tell = body.tellFacilitator === true && kind === "Can't make it";

    const requests = await getRequests();
    const replaced = requests.filter((r) => r.fellowId === fellow.id && r.week === week && (isOpen(r) || r.status === "Noted"));
    if (replaced.length) await update(T.requests, replaced.map((r) => ({ id: r.id, fields: { [F.requests.status]: "Withdrawn" } })), { typecast: true });

    const status = to ? "Pending" : "Noted";
    const [row] = await create(
      T.requests,
      [
        {
          [F.requests.name]: `Week ${week} · ${fellow.name}${to ? ` to ${to.label}` : " can't make it"}`,
          [F.requests.fellow]: [fellow.id],
          [F.requests.week]: week,
          [F.requests.date]: date,
          [F.requests.from]: [home.id],
          ...(to && { [F.requests.to]: [to.id] }),
          [F.requests.kind]: kind,
          [F.requests.status]: status,
          [F.requests.reason]: reason,
          [F.requests.tellFacilitator]: tell,
        },
      ],
      { typecast: true },
    );
    if (kind === "Can't make it" && !fellow.attendance[week]) {
      await markAbsent(fellow, week);
      await expire("roster");
    }

    if (tell) {
      const emails = roster.facilitators.filter((f) => home.facilitatorIds.includes(f.id)).map((f) => f.emails[0]).filter(Boolean);
      if (emails.length) {
        await sendEmail({
          to: emails.join(", "),
          subject: `${fellow.name} can't make the week ${week} session`,
          paragraphs: [
            `${fellow.name} told the portal they can't make your session on ${dayDate(date)} (week ${week}).`,
            ...(reason ? [`Their reason: ${reason}`] : []),
            to ? `They've asked to join ${to.label} that week instead.` : "They haven't requested a switch to another cohort.",
            "Their attendance for that week is marked \"Absent with warning\".",
            "TAISI",
          ],
        }).catch((err) => console.error("facilitator absence email", err));
      }
    }

    // A switch that closes a loop is approved with the rest of the loop.
    const mine: SessionRequest = {
      id: row.id, fellowId: fellow.id, week, date, fromId: home.id, toId: to?.id ?? "", kind, status, reason, tellFacilitator: tell, decidedBy: "", decidedAt: "", created: row.createdTime,
    };
    const others = requests.filter((r) => !replaced.some((x) => x.id === r.id));
    const loop = to ? findLoop(mine, others) : null;
    if (loop) {
      // Their own records, as they'll be after the move above.
      const fellows = (await getRoster()).fellows.map((f) => (f.id === fellow.id && kind === "Can't make it" ? { ...f, attendance: { ...f.attendance, [week]: f.attendance[week] || ("Absent with warning" as const) } } : f));
      await approve([mine, ...loop], "Automatic: a loop of switches", { fellows, cohorts: roster.cohorts, visits: await getVisits() });
    }
    await expire("requests");
    return NextResponse.json({ ok: true, status: loop ? "Approved" : status, loop: loop?.length ?? 0 });
  },
  { role: "fellow" },
);

// A fellow takes back a request that hasn't been decided, or an absence.
export const DELETE = withViewer(
  async (viewer, body) => {
    const r = (await getRequests()).find((x) => x.id === body.id && x.fellowId === viewer.person.id);
    if (!r || !(isOpen(r) || r.status === "Noted")) return fail(404, "That request can't be withdrawn. Email us if plans changed.");
    await update(T.requests, [{ id: r.id, fields: { [F.requests.status]: "Withdrawn" } }], { typecast: true });
    // Taking back "can't make it" means they're coming after all.
    const fellow = viewer.person as Fellow;
    const moved = (await getVisits()).some((v) => v.fellowId === fellow.id && v.week === r.week);
    if (r.kind === "Can't make it" && fellow.attendance[r.week] === "Absent with warning" && !moved) {
      await update(T.fellows, [{ id: fellow.id, fields: { [ATTENDANCE_FIELDS[r.week]]: null } }]);
      await expire("roster");
    }
    await expire("requests");
    return NextResponse.json({ ok: true });
  },
  { role: "fellow" },
);

// An admin, or a facilitator of either cohort, approves or declines a switch.
export const PATCH = withViewer(
  async (viewer, body) => {
    if (!isRecordId(body.id)) return fail(400, "Pick a request.");
    const r = (await getRequests()).find((x) => x.id === body.id);
    if (!r || !isOpen(r) || !r.toId) return fail(404, "That request was already decided or withdrawn.");
    const facilitator = viewer.account.role === "facilitator";
    if (facilitator && r.kind === "Permanent change") return fail(403, "Admins decide permanent changes.");
    if (facilitator && !viewer.cohorts.some((c) => c.id === r.fromId || c.id === r.toId)) return fail(403, "That request isn't for your cohort.");
    const [roster, visits] = await Promise.all([getRoster(), getVisits()]);
    const by = facilitator ? `${viewer.person.name} (facilitator)` : `${viewer.account.email} (admin)`;
    if (body.decision === "approve" && r.kind === "Permanent change") await approvePermanent(r, by, roster);
    else if (body.decision === "approve") await approve([r], by, { fellows: roster.fellows, cohorts: roster.cohorts, visits });
    else if (body.decision === "decline") await decline(r, by, roster);
    else return fail(400, "Approve or decline.");
    return NextResponse.json({ ok: true });
  },
  { role: ["admin", "facilitator"] },
);
