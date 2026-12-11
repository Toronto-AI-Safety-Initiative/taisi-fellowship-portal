import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { choice, formulaString, ids, list, num, str } from "./airtable";
import { cohortName } from "./plan";
import { buildSessions, currentWeekOf, torontoToday, type ScheduleChange, type Session } from "./schedule";
import { readSession, SESSION_COOKIE, fingerprint, type Role } from "./auth";
import { SESSION_QUESTIONS, type Answer } from "./feedbackQuestions";
import type { SurveyWeek } from "./finalSurvey";
import { ATTENDANCE_FIELDS, CONFIRM, F, GOVERNANCE_TRACK, PLAN_SETTING, SETTINGS, T, type AttendanceStatus, type SettingName } from "./schema";

export type Cohort = {
  id: string;
  label: string;
  groupName: string;
  facilitatorIds: string[];
  facilitatorNames: string[];
  currentWeek: number | null;
  location: string;
  address: string;
  format: string;
  sessionDoc: string;
  // The application track it's for, as fellows chose it when applying.
  track: string;
  meeting: Meeting;
  // Its six sessions as they'll actually happen (see buildSessions).
  sessions: Session[];
};

// When a cohort meets, for "next meeting" in the top bar. Times are 24-hour
// "HH:MM" in Toronto; dates are "YYYY-MM-DD".
export type Meeting = { day: string; start: string; end: string; first: string; last: string };

export type Person = { id: string; role: Role; name: string; emails: string[]; cohortIds: string[]; discord?: string };
export type Fellow = Person & {
  email: string;
  discord: string;
  // Filled in the confirmation form.
  confirmed: boolean;
  timetable: string;
  // "Dropped out", "Declined" or "Deferred to winter", or "" while they're in
  // the fellowship, and
  // why, if an admin noted it.
  status: string;
  statusReason: string;
  feedbackWeeks: number[];
  // To-dos they ticked off by hand ("confirm", "week1-readings", "feedback-2").
  ticked: string[];
  attendance: Record<number, AttendanceStatus | "">;
};

export type Account = { id: string; email: string; role: Role; personId: string; hash: string; dismissed: string[] };

export type Week = {
  id: string;
  number: number;
  title: string;
  published: boolean;
  goals: string;
  // The governance track's own title and intro, when it differs.
  govTitle: string;
  govGoals: string;
  // A peek at next week, and the governance track's own.
  nextWeek: string;
  govNextWeek: string;
  prompts: string;
  guide: string;
  // What fellows and facilitators see: a copy of the week and its readings
  // taken when an admin last pressed Publish. The fields above are the draft.
  live: LiveWeek | null;
  publishedAt: string;
};
export type LiveWeek = {
  title: string;
  goals: string;
  govTitle?: string;
  govGoals?: string;
  nextWeek?: string;
  govNextWeek?: string;
  guide: string;
  readings: Reading[];
  // The application tracks this copy is published for; missing or empty
  // means every track. Other tracks see the week as unpublished.
  tracks?: string[];
};

// A week as a track sees it: the governance track gets its own title and
// intro where they're set. No track (an admin's view) gets the main ones.
export function weekForTrack<W extends { title: string; goals: string; govTitle: string; govGoals: string; nextWeek: string; govNextWeek: string }>(
  w: W,
  track: string,
): W {
  if (track !== GOVERNANCE_TRACK) return w;
  return { ...w, title: w.govTitle || w.title, goals: w.govGoals || w.goals, nextWeek: w.govNextWeek || w.nextWeek };
}
// `partOf` is the reading this one belongs to (e.g. one video in a series),
// or "" for a reading of its own. `tracks` is which application tracks it's
// for; empty means every track. `tag` is a short label shown by its title,
// like "Recommended".
export type Reading = {
  id: string;
  week: number;
  title: string;
  url: string;
  section: string;
  time: string;
  note: string;
  partOf: string;
  tracks: string[];
  tag: string;
  // A small heading it sits under within its section, and the reading it
  // can be read instead of (it's listed under that one).
  heading: string;
  insteadOf: string;
  // The only cohorts that see it; empty means every cohort.
  cohorts: string[];
};

// Whether a reading is for a track. No track (e.g. an admin's view) shows all.
// Whether a reading is for a cohort. Readings for some cohorts only are left
// out where there's no cohort (the public curriculum).
export const forCohort = (r: Reading, cohortId: string) => !r.cohorts?.length || r.cohorts.includes(cohortId);

export const forTrack = (r: Reading, track: string) => !track || !r.tracks?.length || r.tracks.includes(track);

export type ReadingLog = {
  readingId: string;
  rating: number | null;
  minutes: number | null;
  done: boolean;
  // From the ⋯ menu: a flagged problem, and feedback with two 1 to 5 scales.
  problem: boolean;
  feedback: string;
  agree: number | null;
  understanding: number | null;
  // Their answer to "How long did this reading take?", if they gave one.
  estimate: string;
};
// A fellow at another cohort's session for one week. Planned means an admin
// moved them there ahead of time and the host hasn't marked them as come yet.
export type Visit = { id: string; fellowId: string; cohortId: string; week: number; planned: boolean };

const ABSENT: (AttendanceStatus | "")[] = ["Absent with warning", "Absent without warning"];

// The fellows expected at a cohort's session in a week: its own fellows who
// aren't at another cohort that week or already marked absent, plus fellows
// visiting from other cohorts.
export function fellowsAtSession(cohortId: string, week: number, fellows: Fellow[], visits: Visit[]) {
  const active = fellows.filter((f) => !f.status);
  const away = (f: Fellow) => visits.some((v) => v.fellowId === f.id && v.week === week && v.cohortId !== cohortId);
  const staying = active.filter((f) => f.cohortIds[0] === cohortId && !away(f) && !ABSENT.includes(f.attendance[week] ?? ""));
  const visitors = active.filter((f) => f.cohortIds[0] !== cohortId && visits.some((v) => v.fellowId === f.id && v.week === week && v.cohortId === cohortId));
  return { staying, visitors };
}
export type Reminder = { id: string; title: string; message: string; link: string; audience: string; cohortId: string; created: string };

const emailsOf = (...values: unknown[]) =>
  [...new Set(values.flatMap((v) => str(v).split(",")).map((e) => e.trim().toLowerCase()).filter(Boolean))];
const weekNumbers = (v: unknown) =>
  (Array.isArray(v) ? v : []).map((x) => /(\d+)/.exec(choice(x))?.[1]).filter(Boolean).map(Number);

// The "Cohort Name" formula joins facilitator, program and group name with
// dashes, and leaves a trailing dash when the group name is empty.
const cleanCohortName = (name: string) => name.replace(/(\s*-\s*)+$/, "").replace(/^(\s*-\s*)+/, "").trim();

// Everyone in the program and every cohort. Small enough to load whole, and
// cached for a minute since organizers edit it by hand in Airtable.
export const getRoster = cache(async () => {
  const opts = { cache: { tags: ["roster"] } } as const;
  const [fellowRows, facilitatorRows, cohortRows, applicantRows, changes] = await Promise.all([
    list(T.fellows, {
      ...opts,
      fields: [...Object.values(F.fellows), ...Object.values(ATTENDANCE_FIELDS)],
    }),
    list(T.facilitators, { ...opts, fields: [F.facilitators.name, F.facilitators.email, F.facilitators.cohorts, F.facilitators.discord] }),
    list(T.cohorts, { ...opts, fields: Object.values(F.cohorts) }),
    list(T.applicants, { ...opts, fields: [F.applicants.schoolEmail, F.applicants.primaryEmail] }),
    getChanges(),
  ]);
  // Both emails on each fellow's application, so either one works at sign-up.
  const applicationEmails = new Map(
    applicantRows.map((r) => [r.id, [r.fields[F.applicants.schoolEmail], r.fields[F.applicants.primaryEmail]]]),
  );

  const fellows: Fellow[] = fellowRows
    .filter((r) => str(r.fields[F.fellows.name]).trim())
    .map((r) => ({
      id: r.id,
      role: "fellow",
      name: str(r.fields[F.fellows.name]).trim(),
      emails: emailsOf(
        r.fields[F.fellows.email],
        r.fields[F.fellows.primaryEmail],
        ...ids(r.fields[F.fellows.applicant]).flatMap((id) => applicationEmails.get(id) ?? []),
      ),
      email: str(r.fields[F.fellows.email]).trim(),
      discord: str(r.fields[F.fellows.discord]).trim(),
      confirmed: ids(r.fields[F.fellows.confirmation]).length > 0,
      timetable: str(r.fields[F.fellows.timetable]).trim(),
      status: choice(r.fields[F.fellows.status]),
      statusReason: str(r.fields[F.fellows.statusReason]).trim(),
      feedbackWeeks: weekNumbers(r.fields[F.fellows.feedbackGiven]),
      ticked: str(r.fields[F.fellows.ticked]).split(/\r?\n/).map((t) => t.trim()).filter(Boolean),
      cohortIds: ids(r.fields[F.fellows.cohort]),
      attendance: Object.fromEntries(
        Object.entries(ATTENDANCE_FIELDS).map(([week, field]) => [week, choice(r.fields[field]) as AttendanceStatus | ""]),
      ),
    }));

  const facilitators: Person[] = facilitatorRows
    .filter((r) => str(r.fields[F.facilitators.name]).trim())
    .map((r) => ({
      id: r.id,
      role: "facilitator",
      name: str(r.fields[F.facilitators.name]).trim(),
      emails: emailsOf(r.fields[F.facilitators.email]),
      cohortIds: ids(r.fields[F.facilitators.cohorts]),
      discord: str(r.fields[F.facilitators.discord]).trim(),
    }));

  const facilitatorName = new Map(facilitators.map((f) => [f.id, f.name]));
  const cohorts: Cohort[] = cohortRows.map((r) => {
    const facilitatorIds = ids(r.fields[F.cohorts.facilitators]);
    const week = /(\d+)/.exec(choice(r.fields[F.cohorts.currentWeek]));
    const groupName = str(r.fields[F.cohorts.groupName]).trim();
    const track = choice(r.fields[F.cohorts.track]);
    const facilitatorNames = facilitatorIds.map((id) => facilitatorName.get(id)).filter((n): n is string => !!n);
    // Cohorts made in the planner are numbered: "3 - AISF - Annie".
    const planned = /^\d+$/.test(groupName) && track ? cohortName(Number(groupName), track, facilitatorNames) : "";
    return {
      id: r.id,
      label: planned || cleanCohortName(str(r.fields[F.cohorts.name])) || "Unnamed cohort",
      groupName,
      facilitatorIds,
      facilitatorNames,
      currentWeek: week ? Number(week[1]) : null,
      location: str(r.fields[F.cohorts.location]).trim(),
      address: str(r.fields[F.cohorts.address]).trim(),
      format: choice(r.fields[F.cohorts.format]),
      sessionDoc: str(r.fields[F.cohorts.sessionDoc]),
      track,
      meeting: {
        day: choice(r.fields[F.cohorts.meetingDay]),
        start: str(r.fields[F.cohorts.startTime]).trim(),
        end: str(r.fields[F.cohorts.endTime]).trim(),
        first: str(r.fields[F.cohorts.firstMeeting]),
        last: str(r.fields[F.cohorts.lastMeeting]),
      },
      sessions: [],
    };
  });

  // Each cohort's sessions as they'll happen, and its current week worked out
  // from them, so it moves on by itself (the Current Week field is only used
  // for a cohort with no first meeting date).
  const today = torontoToday();
  for (const c of cohorts) {
    c.sessions = buildSessions(c.id, c.meeting, changes, (id) => facilitatorName.get(id) ?? "");
    c.currentWeek = currentWeekOf(c, today) ?? c.currentWeek;
  }
  return { fellows, facilitators, cohorts };
});

// Every schedule change (see CHANGE_KINDS in schema.ts).
export async function getChanges(): Promise<ScheduleChange[]> {
  const f = F.changes;
  const rows = await list(T.changes, { fields: Object.values(f), cache: { tags: ["schedule"] } });
  return rows.map((r) => ({
    id: r.id,
    kind: (choice(r.fields[f.kind]) || "No sessions") as ScheduleChange["kind"],
    cohortIds: ids(r.fields[f.cohorts]),
    from: str(r.fields[f.from]),
    to: str(r.fields[f.to]),
    week: num(r.fields[f.week]) ?? 0,
    newDate: str(r.fields[f.newDate]),
    start: str(r.fields[f.start]).trim(),
    end: str(r.fields[f.end]).trim(),
    facilitatorIds: ids(r.fields[f.facilitator]),
    subId: ids(r.fields[f.substitute])[0] || "",
    subName: str(r.fields[f.substituteName]).trim(),
    status: (choice(r.fields[f.status]) || "Approved") as ScheduleChange["status"],
    note: str(r.fields[f.note]).trim(),
    createdBy: str(r.fields[f.createdBy]),
    created: r.createdTime,
  }));
}

export const getAccounts = cache((fresh = false) => loadAccounts(fresh));

// `fresh` skips the cache, for sign-in when the cached copy didn't match:
// an account an organizer added or changed in Airtable works straight away.
async function loadAccounts(fresh: boolean): Promise<Account[]> {
  const rows = await list(T.accounts, {
    fields: [F.accounts.email, F.accounts.role, F.accounts.fellow, F.accounts.facilitator, F.accounts.passwordHash, F.accounts.dismissed],
    cache: fresh ? "none" : { tags: ["accounts"] },
  });
  return rows.flatMap((r) => {
    const label = choice(r.fields[F.accounts.role]);
    const role: Role = label === "Admin" ? "admin" : label === "Facilitator" ? "facilitator" : "fellow";
    const personId = role === "admin" ? "" : ids(r.fields[role === "fellow" ? F.accounts.fellow : F.accounts.facilitator])[0];
    const email = str(r.fields[F.accounts.email]).trim().toLowerCase();
    if ((role !== "admin" && !personId) || !email) return [];
    const dismissed = str(r.fields[F.accounts.dismissed]).split(/\s+/).filter(Boolean);
    return [{ id: r.id, email, role, personId, hash: str(r.fields[F.accounts.passwordHash]), dismissed }];
  });
}

export const getContent = cache(async () => {
  const opts = { cache: { tags: ["content"] } } as const;
  const [weekRows, readingRows] = await Promise.all([
    list(T.weeks, { ...opts, fields: Object.values(F.weeks) }),
    list(T.readings, { ...opts, fields: Object.values(F.readings) }),
  ]);
  const weekNumber = new Map<string, number>();
  const weeks: Week[] = [];
  for (const r of weekRows) {
    const n = num(r.fields[F.weeks.number]);
    if (n === null) continue;
    weekNumber.set(r.id, n);
    weeks.push({
      id: r.id,
      number: n,
      title: str(r.fields[F.weeks.title]).trim(),
      published: r.fields[F.weeks.published] === true,
      goals: str(r.fields[F.weeks.goals]),
      govTitle: str(r.fields[F.weeks.govTitle]).trim(),
      govGoals: str(r.fields[F.weeks.govGoals]),
      nextWeek: str(r.fields[F.weeks.nextWeek]),
      govNextWeek: str(r.fields[F.weeks.govNextWeek]),
      prompts: str(r.fields[F.weeks.prompts]),
      guide: str(r.fields[F.weeks.guide]),
      live: parseLive(str(r.fields[F.weeks.live])),
      publishedAt: str(r.fields[F.weeks.publishedAt]),
    });
  }
  const readings = readingRows
    .map((r) => ({
      reading: {
        id: r.id,
        week: weekNumber.get(ids(r.fields[F.readings.week])[0]) ?? -1,
        title: str(r.fields[F.readings.title]).trim(),
        url: str(r.fields[F.readings.url]).trim(),
        section: choice(r.fields[F.readings.section]) || "Readings",
        time: str(r.fields[F.readings.time]).trim(),
        note: str(r.fields[F.readings.note]),
        partOf: ids(r.fields[F.readings.partOf])[0] ?? "",
        tracks: (Array.isArray(r.fields[F.readings.tracks]) ? (r.fields[F.readings.tracks] as unknown[]) : []).map(choice).filter(Boolean),
        tag: str(r.fields[F.readings.tag]).trim(),
        heading: str(r.fields[F.readings.heading]).trim(),
        insteadOf: ids(r.fields[F.readings.insteadOf])[0] ?? "",
        cohorts: ids(r.fields[F.readings.cohorts]),
      },
      order: num(r.fields[F.readings.order]) ?? Number.MAX_SAFE_INTEGER,
    }))
    .filter(({ reading }) => reading.week >= 0 && reading.title)
    .sort((a, b) => a.order - b.order)
    .map(({ reading }) => reading);
  return { weeks: weeks.sort((a, b) => a.number - b.number), readings: sortReadings(readings) };
});

function parseLive(text: string): LiveWeek | null {
  if (!text) return null;
  try {
    const v = JSON.parse(text);
    return v && Array.isArray(v.readings) ? v : null;
  } catch {
    return null;
  }
}

// Core, Optional, Recommended and Extra come first in that order; any other
// section follows in the order it first appears. Within a section, the set
// order.
const SECTION_ORDER = ["Core", "Optional", "Recommended", "Extra"];
export function sortReadings(readings: Reading[]) {
  const firstSeen = new Map<string, number>();
  readings.forEach((r, i) => firstSeen.has(r.section) || firstSeen.set(r.section, i));
  const rank = (s: string) => (SECTION_ORDER.includes(s) ? SECTION_ORDER.indexOf(s) : SECTION_ORDER.length + (firstSeen.get(s) ?? 0));
  return readings.map((r, i) => ({ r, i })).sort((a, b) => rank(a.r.section) - rank(b.r.section) || a.i - b.i).map(({ r }) => r);
}

// The weeks and readings as fellows and facilitators see them: each week's
// published copy. Facilitators also get weeks that haven't been published
// yet, from the draft, so they can prepare; `draft` marks those. A week
// published for some tracks only counts as unpublished for the others; no
// track (an admin's view) sees every published week.
export function liveContent(content: Awaited<ReturnType<typeof getContent>>, includeUnpublished: boolean, track = "") {
  const weeks: (Week & { draft: boolean })[] = [];
  const readings: Reading[] = [];
  for (const w of content.weeks) {
    if (w.live && (!track || !w.live.tracks?.length || w.live.tracks.includes(track))) {
      weeks.push({
        ...w,
        title: w.live.title,
        goals: w.live.goals,
        govTitle: w.live.govTitle ?? "",
        govGoals: w.live.govGoals ?? "",
        nextWeek: w.live.nextWeek ?? "",
        govNextWeek: w.live.govNextWeek ?? "",
        guide: w.live.guide,
        draft: false,
      });
      // Copies published before readings had tracks count as every track.
      readings.push(...w.live.readings.map((r) => ({ ...r, tracks: r.tracks ?? [], tag: r.tag ?? "", heading: r.heading ?? "", insteadOf: r.insteadOf ?? "", cohorts: r.cohorts ?? [], week: w.number })));
    } else if (includeUnpublished) {
      weeks.push({ ...w, draft: true });
      readings.push(...content.readings.filter((r) => r.week === w.number));
    }
  }
  return { weeks, readings };
}

// The announcement banner shown across the portal: its text and link, from
// the "Announcement" row in Portal Settings (link in URL; Data holds
// {"text", "until"} as JSON, or plain text from before there was an end).
// `until` is when it comes down, a Toronto date and time like
// "2026-10-16T15:15". Empty text, or a time that's passed, means no banner;
// `live` says which, while the admin form still gets the saved text.
export const ANNOUNCEMENT_SETTING = "Announcement";
type Announcement = {
  text: string;
  url: string;
  until: string;
  live: boolean;
  for: string[];
  session: { cohort: string; week: number } | null;
};
function parseAnnouncement(fields: Record<string, unknown> | undefined): Announcement {
  const data = str(fields?.[F.settings.data]).trim();
  let text = data;
  let until = "";
  let only: string[] = [];
  let session: Announcement["session"] = null;
  if (data.startsWith("{")) {
    try {
      const parsed = JSON.parse(data);
      text = str(parsed.text).trim();
      until = str(parsed.until).trim();
      if (Array.isArray(parsed.for)) only = parsed.for.map(String);
      if (parsed.session && typeof parsed.session === "object") {
        const cohort = str(parsed.session.cohort).trim();
        const week = Number(parsed.session.week);
        if (cohort && Number.isInteger(week)) session = { cohort, week };
      }
    } catch {}
  }
  // Toronto's wall-clock time now, in the same shape as `until`.
  const now = new Date().toLocaleString("sv-SE", { timeZone: "America/Toronto" }).replace(" ", "T").slice(0, 16);
  return { text, url: str(fields?.[F.settings.url]).trim(), until, live: !!text && (!until || now < until), for: only, session };
}

// Who a session banner is for: the fellows expected at that cohort's session
// that week (fellowsAtSession, so switches and moves count) and whoever leads
// it (the substitute, if there is one, else the cohort's facilitators).
async function sessionAudience({ cohort: cohortId, week }: { cohort: string; week: number }) {
  const [{ fellows, cohorts }, visits] = await Promise.all([getRoster(), getVisits()]);
  const cohort = cohorts.find((c) => c.id === cohortId);
  if (!cohort) return [];
  const { staying, visitors } = fellowsAtSession(cohortId, week, fellows, visits);
  const subId = cohort.sessions.find((s) => s.week === week)?.subId;
  return [...staying, ...visitors].map((f) => f.id).concat(subId ? [subId] : cohort.facilitatorIds);
}
export const getAnnouncement = cache(async (): Promise<Announcement> => {
  const rows = await list(T.settings, { fields: [F.settings.name, F.settings.url, F.settings.data], cache: { tags: ["settings"] } });
  return parseAnnouncement(rows.find((r) => str(r.fields[F.settings.name]).trim() === ANNOUNCEMENT_SETTING)?.fields);
});

// Every banner showing now for this person: the main one, plus any
// "Announcement: …" rows whose Data names them, either by "for": [Fellow or
// Facilitator record IDs] (a note for one person, like a facilitator
// reminder) or by "session": {"cohort": <Cohort record ID>, "week": N} (for
// everyone at that session, worked out when the page loads). A row with both
// shows to either.
export const getAnnouncementsFor = cache(async (personId: string): Promise<Announcement[]> => {
  const rows = await list(T.settings, { fields: [F.settings.name, F.settings.url, F.settings.data], cache: { tags: ["settings"] } });
  const live = rows
    .filter((r) => str(r.fields[F.settings.name]).trim().startsWith(ANNOUNCEMENT_SETTING))
    .map((r) => parseAnnouncement(r.fields))
    .filter((a) => a.live);
  const shown = await Promise.all(
    live.map(async (a) => {
      if (!a.for.length && !a.session) return true;
      if (a.for.includes(personId)) return true;
      return !!a.session && (await sessionAudience(a.session)).includes(personId);
    }),
  );
  return live.filter((_, i) => shown[i]);
});

export const getSettings = cache(async (): Promise<Record<SettingName, string>> => {
  const rows = await list(T.settings, { fields: [F.settings.name, F.settings.url], cache: { tags: ["settings"] } });
  const found = new Map(rows.map((r) => [str(r.fields[F.settings.name]).trim(), str(r.fields[F.settings.url]).trim()]));
  return Object.fromEntries(SETTINGS.map((s) => [s.name, found.get(s.name) ?? ""])) as Record<SettingName, string>;
});

// What the cohort planner needs beyond the roster: each fellow's major, year
// and track from their application, their applicant record id, each
// facilitator's weekly slots, and the saved draft. Read fresh, since the
// planner is where cohorts get decided.
export async function getPlannerData() {
  const [profiles, facilitatorRows, settingRows] = await Promise.all([
    getBackgrounds(),
    list(T.facilitators, { fields: [F.facilitators.name, F.facilitators.preferences, F.facilitators.comments, ...F.facilitators.availability], cache: "none" }),
    list(T.settings, { fields: [F.settings.data], filter: `{Setting} = ${formulaString(PLAN_SETTING)}`, cache: "none" }),
  ]);
  // Read fresh too, so a facilitator who just filled in the form shows up.
  const facilitators = facilitatorRows
    .filter((r) => str(r.fields[F.facilitators.name]).trim())
    .map((r) => ({
      id: r.id,
      name: str(r.fields[F.facilitators.name]).trim(),
      preferences: str(r.fields[F.facilitators.preferences]).trim(),
      comments: str(r.fields[F.facilitators.comments]).trim(),
      slots: F.facilitators.availability.map((field) => (Array.isArray(r.fields[field]) ? r.fields[field].map(choice) : [])),
    }));
  let draft: unknown = null;
  try {
    draft = JSON.parse(str(settingRows[0]?.fields[F.settings.data]) || "null");
  } catch {}
  return { profiles, facilitators, draft, draftRowId: settingRows[0]?.id ?? "" };
}

// Each fellow's background from their application: major, year, track,
// and what they wrote about AI safety and ML. Keyed by fellow id; fellows
// with no linked application are missing.
export async function getBackgrounds() {
  const [fellowRows, applicantRows] = await Promise.all([
    list(T.fellows, { fields: [F.fellows.applicant], cache: "none" }),
    list(T.applicants, {
      fields: [F.applicants.major, F.applicants.year, F.applicants.track, F.applicants.prior, F.applicants.hopes, F.applicants.ml, F.applicants.linkedin, F.applicants.resume],
      cache: "none",
    }),
  ]);
  const applicants = new Map(applicantRows.map((r) => [r.id, r.fields]));
  return new Map(
    fellowRows.flatMap((r) => {
      const a = applicants.get(ids(r.fields[F.fellows.applicant])[0]);
      if (!a) return [];
      return [
        [
          r.id,
          {
            major: str(a[F.applicants.major]).trim(),
            year: choice(a[F.applicants.year]),
            track: choice(a[F.applicants.track]),
            prior: str(a[F.applicants.prior]).trim(),
            hopes: str(a[F.applicants.hopes]).trim(),
            ml: str(a[F.applicants.ml]).trim(),
            // Free text: usually a LinkedIn or personal site, sometimes more.
            links: str(a[F.applicants.linkedin]).trim(),
            // Airtable's file links expire after a few hours; this is read fresh.
            resume: (Array.isArray(a[F.applicants.resume]) ? (a[F.applicants.resume] as { filename?: string; url?: string }[]) : [])
              .filter((f) => typeof f.url === "string")
              .map((f) => ({ name: f.filename || "Resume", url: f.url! })),
          },
        ] as const,
      ];
    }),
  );
}

// Sign-ups from emails that aren't on any application, waiting for an admin
// to say who they are. Read fresh for the admin People tab.
export async function getSignupRequests() {
  const rows = await list(T.signupRequests, {
    fields: [F.signupRequests.email, F.signupRequests.name, F.signupRequests.status],
    filter: `{Status} = 'Waiting'`,
    cache: "none",
  });
  return rows
    .map((r) => ({ id: r.id, email: str(r.fields[F.signupRequests.email]), name: str(r.fields[F.signupRequests.name]), created: r.createdTime }))
    .sort((a, b) => a.created.localeCompare(b.created));
}

export type SentEmail = { id: string; subject: string; to: string; cc: string; kind: string; body: string; sentAt: string };

// Emails the organizers sent each fellow, newest first, keyed by fellow id.
// Read fresh for the admin People tab.
export async function getSentEmails() {
  const rows = await list(T.sentEmails, { cache: "none" });
  const out = new Map<string, SentEmail[]>();
  for (const r of rows) {
    const email: SentEmail = {
      id: r.id,
      subject: str(r.fields[F.sentEmails.subject]),
      to: str(r.fields[F.sentEmails.to]),
      cc: str(r.fields[F.sentEmails.cc]),
      kind: choice(r.fields[F.sentEmails.kind]),
      body: str(r.fields[F.sentEmails.body]),
      sentAt: str(r.fields[F.sentEmails.sentAt]),
    };
    for (const id of ids(r.fields[F.sentEmails.fellow])) out.set(id, [...(out.get(id) ?? []), email]);
  }
  for (const list of out.values()) list.sort((a, b) => b.sentAt.localeCompare(a.sentAt));
  return out;
}

// Who has an account and when they last signed in, for the admin People
// tab.
export async function getPeopleActivity() {
  const accountRows = await list(T.accounts, { fields: [F.accounts.email, F.accounts.fellow, F.accounts.facilitator, F.accounts.lastSignIn], cache: "none" });
  const accounts = new Map<string, { email: string; lastSignIn: string }>();
  for (const r of accountRows) {
    const person = ids(r.fields[F.accounts.fellow])[0] ?? ids(r.fields[F.accounts.facilitator])[0];
    if (person) accounts.set(person, { email: str(r.fields[F.accounts.email]), lastSignIn: str(r.fields[F.accounts.lastSignIn]) });
  }
  return { accounts };
}

// Someone's own logs are read fresh: only they write them, and they expect
// to see what they just saved. Keyed by the person's record id, fellow or
// facilitator.
export async function getReadingLogs(personId: string): Promise<ReadingLog[]> {
  const rows = await list(T.readingLogs, {
    fields: [F.readingLogs.reading, F.readingLogs.rating, F.readingLogs.minutes, F.readingLogs.done, F.readingLogs.problem, F.readingLogs.feedback, F.readingLogs.agree, F.readingLogs.understanding, F.readingLogs.estimate],
    filter: `LEFT({Key}, 18) = ${formulaString(`${personId}:`)}`,
    cache: "none",
  });
  return rows.map((r) => ({
    readingId: ids(r.fields[F.readingLogs.reading])[0] || "",
    rating: num(r.fields[F.readingLogs.rating]),
    minutes: num(r.fields[F.readingLogs.minutes]),
    done: r.fields[F.readingLogs.done] === true,
    problem: r.fields[F.readingLogs.problem] === true,
    estimate: choice(r.fields[F.readingLogs.estimate]),
    feedback: str(r.fields[F.readingLogs.feedback]),
    agree: num(r.fields[F.readingLogs.agree]),
    understanding: num(r.fields[F.readingLogs.understanding]),
  }));
}

export const noteKey = (personId: string, week: number) => `${personId}:${week}`;

// A person's notes for a week, and (for facilitators) their own edited copy
// of the week's guide, if they've made one.
export async function getNote(personId: string, week: number) {
  const rows = await list(T.notes, {
    fields: [F.notes.notes, F.notes.personalGuide],
    filter: `{Key} = ${formulaString(noteKey(personId, week))}`,
    cache: "none",
  });
  return {
    notes: str(rows[0]?.fields[F.notes.notes]),
    guide: str(rows[0]?.fields[F.notes.personalGuide]),
  };
}

export async function getVisits(): Promise<Visit[]> {
  const rows = await list(T.visits, {
    fields: [F.visits.fellow, F.visits.cohort, F.visits.week, F.visits.planned],
    cache: { tags: ["visits"] },
  });
  return rows.map((r) => ({
    id: r.id,
    fellowId: ids(r.fields[F.visits.fellow])[0] || "",
    cohortId: ids(r.fields[F.visits.cohort])[0] || "",
    week: num(r.fields[F.visits.week]) ?? -1,
    planned: r.fields[F.visits.planned] === true,
  }));
}

export const getReminders = cache(async (): Promise<Reminder[]> => {
  const rows = await list(T.reminders, { fields: Object.values(F.reminders), cache: { tags: ["reminders"] } });
  return rows
    .map((r) => ({
      id: r.id,
      title: str(r.fields[F.reminders.title]).trim(),
      message: str(r.fields[F.reminders.message]).trim(),
      link: str(r.fields[F.reminders.link]).trim(),
      audience: choice(r.fields[F.reminders.audience]) || "Everyone",
      cohortId: ids(r.fields[F.reminders.cohort])[0] || "",
      created: r.createdTime,
    }))
    .filter((r) => r.title)
    .sort((a, b) => b.created.localeCompare(a.created));
});

// Reminders meant for this person that they haven't marked done.
export async function getInbox(viewer: Viewer) {
  if (viewer.account.role === "admin") return [];
  const audience = viewer.account.role === "fellow" ? "Fellows" : "Facilitators";
  const mine = new Set(viewer.cohorts.map((c) => c.id));
  return (await getReminders()).filter(
    (r) =>
      (r.audience === "Everyone" || r.audience === audience) &&
      (!r.cohortId || mine.has(r.cohortId)) &&
      !viewer.account.dismissed.includes(r.id),
  );
}

// Weeks this facilitator has sent a session report for, for this cohort.
export async function getReportWeeks(cohortId: string, facilitatorName: string) {
  const rows = await list(T.facilitatorReport, {
    fields: [F.facilitatorReport.name, F.facilitatorReport.cohort, F.facilitatorReport.week],
    cache: { tags: ["reports"] },
  });
  return rows
    .filter((r) => ids(r.fields[F.facilitatorReport.cohort]).includes(cohortId) && str(r.fields[F.facilitatorReport.name]) === facilitatorName)
    .flatMap((r) => weekNumbers([r.fields[F.facilitatorReport.week]]));
}

export type SessionFeedback = {
  id: string;
  date: string;
  cohortId: string;
  week: string;
  overall: number | null;
  facilitation: number | null;
  food: number | null;
  prepTime: string;
  workedWell: string;
  notSoWell: string;
  suggestions: string;
  comments: string;
  name: string;
  facilitatorBetter: string;
  facilitatorWell: string;
  poorTopic: string;
  grasped: string;
  diveDeeper: string;
};
export type FacilitatorReport = {
  id: string;
  date: string;
  name: string;
  cohortId: string;
  week: string;
  overall: number | null;
  food: number | null;
  prepTime: string;
  comments: string;
  guide: string;
  support: string;
  anythingElse: string;
  poorTopic: string;
  grasped: string;
};
export type ReadingLogRow = ReadingLog & { fellowId: string };

// Everything fellows and facilitators have sent, for the admin Feedback tab.
// Read fresh each time, since it's only loaded when an admin opens the tab.
export async function getFeedback() {
  const [session, reports, anonymous, logs] = await Promise.all([
    list(T.sessionFeedback, { fields: Object.values(F.sessionFeedback), cache: "none" }),
    list(T.facilitatorReport, { fields: Object.values(F.facilitatorReport), cache: "none" }),
    list(T.anonymousFeedback, { fields: [F.anonymousFeedback.notes], cache: "none" }),
    list(T.readingLogs, {
      fields: [F.readingLogs.fellow, F.readingLogs.reading, F.readingLogs.rating, F.readingLogs.minutes, F.readingLogs.done, F.readingLogs.problem, F.readingLogs.feedback, F.readingLogs.agree, F.readingLogs.understanding, F.readingLogs.estimate],
      cache: "none",
    }),
  ]);
  const f = F.sessionFeedback;
  const g = F.facilitatorReport;
  const newestFirst = <T extends { date: string }>(rows: T[]) => rows.sort((a, b) => b.date.localeCompare(a.date));
  return {
    session: newestFirst(
      session.map((r) => ({
        id: r.id,
        date: str(r.fields[f.date]) || r.createdTime,
        cohortId: ids(r.fields[f.cohort])[0] || "",
        week: choice(r.fields[f.week]),
        overall: num(r.fields[f.overall]),
        facilitation: num(r.fields[f.facilitation]),
        food: num(r.fields[f.food]),
        prepTime: choice(r.fields[f.prepTime]),
        workedWell: str(r.fields[f.workedWell]),
        notSoWell: str(r.fields[f.notSoWell]),
        suggestions: str(r.fields[f.suggestions]),
        comments: str(r.fields[f.comments]),
        name: str(r.fields[f.name]),
        facilitatorBetter: str(r.fields[f.facilitatorBetter]),
        facilitatorWell: str(r.fields[f.facilitatorWell]),
        poorTopic: str(r.fields[f.poorTopic]),
        grasped: str(r.fields[f.grasped]),
        diveDeeper: str(r.fields[f.diveDeeper]),
      })),
    ) satisfies SessionFeedback[],
    reports: newestFirst(
      reports.map((r) => ({
        id: r.id,
        date: r.createdTime,
        name: str(r.fields[g.name]),
        cohortId: ids(r.fields[g.cohort])[0] || "",
        week: choice(r.fields[g.week]),
        overall: num(r.fields[g.overall]),
        food: num(r.fields[g.food]),
        prepTime: choice(r.fields[g.prepTime]),
        comments: str(r.fields[g.comments]),
        guide: str(r.fields[g.guide]),
        support: str(r.fields[g.support]),
        anythingElse: str(r.fields[g.anythingElse]),
        poorTopic: str(r.fields[g.poorTopic]),
        grasped: str(r.fields[g.grasped]),
      })),
    ) satisfies FacilitatorReport[],
    anonymous: newestFirst(
      anonymous
        .map((r) => ({ id: r.id, date: r.createdTime, message: str(r.fields[F.anonymousFeedback.notes]).trim() }))
        .filter((r) => r.message),
    ),
    logs: logs.map((r) => ({
      fellowId: ids(r.fields[F.readingLogs.fellow])[0] || "",
      readingId: ids(r.fields[F.readingLogs.reading])[0] || "",
      rating: num(r.fields[F.readingLogs.rating]),
      minutes: num(r.fields[F.readingLogs.minutes]),
      done: r.fields[F.readingLogs.done] === true,
      estimate: choice(r.fields[F.readingLogs.estimate]),
      problem: r.fields[F.readingLogs.problem] === true,
      feedback: str(r.fields[F.readingLogs.feedback]),
      agree: num(r.fields[F.readingLogs.agree]),
      understanding: num(r.fields[F.readingLogs.understanding]),
    })) satisfies ReadingLogRow[],
  };
}

// `preview` is set when an admin is looking through a stand-in fellow's or
// facilitator's eyes. Nothing done in a preview is saved.
export const memoKey = (cohortId: string, week: number) => `${cohortId}:${week}`;

// The facilitator's memo to their cohort for a week, and who wrote it.
export async function getMemo(cohortId: string, week: number) {
  const rows = await list(T.memos, {
    fields: [F.memos.memo, F.memos.facilitator],
    filter: `{Key} = ${formulaString(memoKey(cohortId, week))}`,
    cache: { tags: ["memos"] },
  });
  const { facilitators } = await getRoster();
  const authorId = ids(rows[0]?.fields[F.memos.facilitator])[0];
  return { text: str(rows[0]?.fields[F.memos.memo]).trim(), author: facilitators.find((f) => f.id === authorId)?.name ?? "" };
}

// What fellows said about their facilitator, for the facilitator's Feedback
// tab. Only those two answers and the week: no names or other answers.
// Every answer in a cohort's end-of-session feedback, newest first, with the
// fellow's name only where they chose to include it.
export type SessionFeedbackRow = {
  id: string;
  week: number | null;
  date: string;
  name: string;
  overall: number | null;
  facilitation: number | null;
  food: number | null;
  prepTime: string;
  answers: Record<string, string>;
};
// The session feedback fellows sent with their name ticked, by name and
// week ("name|week"), as question and answer pairs (only questions they
// answered). Anonymous responses can't be tied to anyone, so they're left out.
export async function getNamedFeedback(): Promise<Map<string, Answer[]>> {
  const f = F.sessionFeedback;
  const rows = await list(T.sessionFeedback, { fields: Object.values(f), cache: { tags: ["session-feedback"] } });
  const out = new Map<string, Answer[]>();
  for (const r of rows) {
    const name = str(r.fields[f.name]).trim().toLowerCase();
    const week = Number(/(\d+)/.exec(choice(r.fields[f.week]))?.[1] ?? NaN);
    if (!name || !week) continue;
    const answers = SESSION_QUESTIONS.flatMap(([key, q]) => {
      const v = r.fields[f[key]];
      const a = typeof v === "number" ? `${v} out of ${key === "food" ? 5 : 10}` : choice(v) || str(v).trim();
      return a ? [{ q, a }] : [];
    });
    out.set(`${name}|${week}`, answers);
  }
  return out;
}

export async function getFacilitatorFeedback(cohortId: string): Promise<SessionFeedbackRow[]> {
  const f = F.sessionFeedback;
  const texts = { facilitatorBetter: f.facilitatorBetter, facilitatorWell: f.facilitatorWell, workedWell: f.workedWell, notSoWell: f.notSoWell, suggestions: f.suggestions, poorTopic: f.poorTopic, grasped: f.grasped, diveDeeper: f.diveDeeper, comments: f.comments };
  const rows = await list(T.sessionFeedback, {
    fields: [f.cohort, f.week, f.date, f.name, f.overall, f.facilitation, f.food, f.prepTime, ...Object.values(texts)],
    cache: { tags: ["session-feedback"] },
  });
  return rows
    .filter((r) => ids(r.fields[f.cohort]).includes(cohortId))
    .map((r) => ({
      id: r.id,
      week: Number(/(\d+)/.exec(choice(r.fields[f.week]))?.[1] ?? NaN) || null,
      date: str(r.fields[f.date]) || r.createdTime,
      name: str(r.fields[f.name]).trim(),
      overall: num(r.fields[f.overall]),
      facilitation: num(r.fields[f.facilitation]),
      food: num(r.fields[f.food]),
      prepTime: choice(r.fields[f.prepTime]),
      answers: Object.fromEntries(Object.entries(texts).map(([k, id]) => [k, str(r.fields[id]).trim()])),
    }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export type Viewer = { account: Account; person: Person | Fellow; cohorts: Cohort[]; preview?: boolean };

async function signedIn() {
  const session = readSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) return null;
  const account = (await getAccounts()).find((a) => a.id === session.account);
  return account && fingerprint(account.hash) === session.fp ? account : null;
}

// The signed-in person, or null. Checked against Airtable on every request,
// so deleting someone's account row signs them out within a few minutes.
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const preview = (await cookies()).get(PREVIEW_COOKIE)?.value;
  const account = await signedIn();
  if (preview && (localDemo() || account?.role === "admin")) {
    if (preview === "admin" && localDemo()) return adminViewer({ ...PREVIEW_ACCOUNT, email: "demo@taisi.ca", role: "admin" });
    if (preview === "fellow" || preview === "facilitator") return previewViewer(preview);
    if (preview.startsWith("facilitator:")) return previewViewer("facilitator", preview.slice("facilitator:".length));
    if (preview.startsWith("fellow:")) return previewViewer("fellow", "", preview.slice("fellow:".length));
  }
  if (!account) return null;
  if (account.role === "admin") return adminViewer(account);
  const roster = await getRoster();
  const people: Person[] = account.role === "fellow" ? roster.fellows : roster.facilitators;
  const person = people.find((p) => p.id === account.personId);
  if (!person) return null;
  // A facilitator also gets any cohort they're substituting for.
  const cohorts = roster.cohorts.filter((c) => person.cohortIds.includes(c.id) || (account.role === "facilitator" && c.sessions.some((s) => s.subId === person.id)));
  return { account, person, cohorts };
});

// Whether an admin is signed in, whatever they're previewing.
export async function isAdminSignedIn() {
  return (await signedIn())?.role === "admin";
}

// Admins aren't on the roster: they are anyone with a verified @taisi.ca
// email, and they see every cohort.
async function adminViewer(account: Account): Promise<Viewer> {
  const { cohorts } = await getRoster();
  return { account, person: { id: account.id, role: "admin", name: account.email, emails: [account.email], cohortIds: [] }, cohorts };
}

// Previews: an admin (or anyone on a local dev server with PORTAL_DEMO=1)
// can see the portal as a stand-in fellow or facilitator in the first
// cohort. See src/app/preview.
export const PREVIEW_COOKIE = "taisi_portal_preview";
export const localDemo = () => process.env.NODE_ENV === "development" && process.env.PORTAL_DEMO === "1";

// Stand-in fellows for the facilitator preview's attendance list, shown when
// the cohort has no real fellows yet.
export const DEMO_FELLOW_PREFIX = "demo-";
const standIn = (id: string, name: string): Fellow => ({
  id,
  role: "fellow",
  name,
  emails: [],
  cohortIds: [],
  email: "",
  discord: "",
  confirmed: false,
  timetable: "",
  status: "",
  statusReason: "",
  feedbackWeeks: [],
  ticked: [],
  attendance: {},
});
export const DEMO_FELLOWS: Fellow[] = ["Ada Okafor", "Ben Tremblay", "Chloe Nguyen", "Dev Patel", "Emma Laurent", "Farid Haddad", "Grace Kim", "Hugo Moreau"].map(
  (name, i) => standIn(`${DEMO_FELLOW_PREFIX}${i}`, name),
);

const PREVIEW_ACCOUNT: Account = { id: "demo", email: "demo", role: "fellow", personId: "", hash: "", dismissed: [] };

// `asId` previews that facilitator with their own cohorts (their private
// notes and guide edits stay hidden; see the cohort page). `cohortId` puts
// the stand-in in that cohort instead of the first.
async function previewViewer(role: "fellow" | "facilitator", asId = "", cohortId = ""): Promise<Viewer> {
  const roster = await getRoster();
  const real = asId ? roster.facilitators.find((f) => f.id === asId) : undefined;
  if (real) {
    const theirs = roster.cohorts.filter((c) => real.cohortIds.includes(c.id));
    return { account: { ...PREVIEW_ACCOUNT, role: "facilitator", personId: real.id }, person: real, cohorts: theirs, preview: true };
  }
  const picked = roster.cohorts.find((c) => c.id === cohortId);
  const cohorts = picked ? [picked] : roster.cohorts.slice(0, 1);
  const person: Person | Fellow =
    role === "fellow"
      ? { ...standIn(`${DEMO_FELLOW_PREFIX}fellow`, "Preview fellow"), cohortIds: cohorts.map((c) => c.id) }
      : { id: `${DEMO_FELLOW_PREFIX}facilitator`, role: "facilitator", name: "Preview facilitator", emails: [], cohortIds: cohorts.map((c) => c.id) };
  return { account: { ...PREVIEW_ACCOUNT, role, personId: person.id }, person, cohorts, preview: true };
}

// A confirmation form row, as the form's answers.
export type ConfirmAnswers = {
  name: string;
  email: string;
  discord: string;
  attend: boolean;
  readings: boolean;
  survey: (number | null)[];
  mixer: string;
  excitement: number | null;
  anythingElse: string;
};
// Weeks 1 to 6 as a fellow's track has them, with each week's core reading
// titles (not stand-ins), for rating each week's readings in the end of
// fellowship feedback. Weeks not published yet come from the draft.
export async function surveyWeeks(track: string, cohortId: string): Promise<SurveyWeek[]> {
  const live = liveContent(await getContent(), true, track);
  return live.weeks
    .filter((w) => w.number >= 1 && w.number <= 6)
    .map((w) => ({
      number: w.number,
      title: weekForTrack(w, track).title,
      readings: live.readings
        .filter((r) => r.week === w.number && r.section === "Core" && !r.partOf && !r.insteadOf && forTrack(r, track) && forCohort(r, cohortId))
        .map((r) => r.title.split(" – ")[0]),
    }));
}

// Every end of fellowship response, for the admin Feedback tab: the answers
// by question id (see src/lib/finalSurvey.ts), the fellow's answers to the
// same items in the confirmation form (`start`, by item, or null if no
// confirmation is found), and their week 6 session feedback. Read fresh.
export type FinalSurveyRow = {
  id: string;
  fellowId: string;
  name: string;
  cohortId: string;
  track: string;
  sentAt: string;
  answers: Record<string, number | string | string[]>;
  comments: string;
  start: (number | null)[] | null;
  session: Answer[];
};
export async function getFinalSurveys(): Promise<FinalSurveyRow[]> {
  const [rows, confirmations, roster, named] = await Promise.all([
    list(T.finalSurvey, { cache: "none" }),
    getConfirmations(),
    getRoster(),
    getNamedFeedback(),
  ]);
  return rows
    .map((r) => {
      const fellowId = ids(r.fields[F.finalSurvey.fellow])[0] ?? str(r.fields[F.finalSurvey.key]);
      const fellow = roster.fellows.find((f) => f.id === fellowId);
      const name = fellow?.name ?? str(r.fields[F.finalSurvey.name]);
      const answers: FinalSurveyRow["answers"] = {};
      for (const [qid, field] of Object.entries(F.finalSurvey.answers)) {
        const v = r.fields[field];
        if (typeof v === "number") answers[qid] = v;
        else if (Array.isArray(v)) answers[qid] = v.map(choice).filter(Boolean);
        else if (choice(v) || str(v).trim()) answers[qid] = choice(v) || str(v).trim();
      }
      // Their confirmation: the one linked to them, else one sent with their email.
      const emails = new Set(fellow?.emails ?? []);
      const confirmation =
        confirmations.findLast((c) => c.fellowIds.includes(fellowId)) ?? confirmations.findLast((c) => !c.fellowIds.length && emails.has(c.answers.email));
      return {
        id: r.id,
        fellowId,
        name,
        cohortId: ids(r.fields[F.finalSurvey.cohort])[0] ?? "",
        track: str(r.fields[F.finalSurvey.track]),
        sentAt: str(r.fields[F.finalSurvey.sentAt]) || r.createdTime,
        answers,
        comments: str(r.fields[F.finalSurvey.comments]),
        start: confirmation?.answers.survey ?? null,
        session: named.get(`${name.trim().toLowerCase()}|6`) ?? [],
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

// Whether a fellow has sent the end of fellowship feedback.
export async function finalSurveySent(fellowId: string) {
  const rows = await list(T.finalSurvey, { fields: [F.finalSurvey.key], cache: { tags: ["final-survey"] } });
  return rows.some((r) => str(r.fields[F.finalSurvey.key]) === fellowId);
}

export type Confirmation = { id: string; fellowIds: string[]; createdTime: string; answers: ConfirmAnswers };

// Every confirmation form row, oldest first. Read fresh.
export async function getConfirmations(): Promise<Confirmation[]> {
  const rows = await list(T.confirmations, { cache: "none" });
  const n = (v: unknown) => (typeof v === "number" ? v : null);
  return rows
    .map((r) => ({
      id: r.id,
      fellowIds: ids(r.fields[F.confirmations.fellow]),
      createdTime: r.createdTime,
      answers: {
        name: str(r.fields[F.confirmations.name]).trim(),
        email: str(r.fields[F.confirmations.email]).trim().toLowerCase(),
        discord: str(r.fields[F.confirmations.discord]).trim(),
        attend: r.fields[F.confirmations.attend] === true,
        readings: r.fields[F.confirmations.readings] === true,
        survey: F.confirmations.survey.map((f) => n(r.fields[f])),
        mixer: choice(r.fields[F.confirmations.mixer]),
        excitement: n(r.fields[F.confirmations.excitement]),
        anythingElse: str(r.fields[F.confirmations.anythingElse]),
      },
    }))
    .sort((a, b) => a.createdTime.localeCompare(b.createdTime));
}

// Whether confirmation answers can still be changed.
export const confirmEditable = () => Date.now() < Date.parse(CONFIRM.editUntil);

// What every fellow logged on every reading, for the admin readings
// overview. Read fresh, since it's only loaded when an admin opens it.
export async function getReadingLogStats() {
  const l = F.readingLogs;
  const rows = await list(T.readingLogs, { fields: [l.fellow, l.facilitator, l.reading, l.rating, l.minutes, l.done, l.problem, l.feedback, l.agree, l.understanding], cache: "none" });
  return rows.map((r) => ({
    // Who logged it: a fellow, or a facilitator rating it.
    personId: ids(r.fields[l.fellow])[0] || ids(r.fields[l.facilitator])[0] || "",
    readingId: ids(r.fields[l.reading])[0] || "",
    rating: num(r.fields[l.rating]),
    minutes: num(r.fields[l.minutes]),
    done: r.fields[l.done] === true,
    problem: r.fields[l.problem] === true,
    feedback: str(r.fields[l.feedback]),
    agree: num(r.fields[l.agree]),
    understanding: num(r.fields[l.understanding]),
  }));
}

// Fellows facilitators highlighted in their session reports: by fellow, each
// week it happened, who said so, and what they said about them.
export type Highlight = { week: number; by: string; note: string };
export async function getHighlights() {
  const r = F.facilitatorReport;
  const rows = await list(T.facilitatorReport, { fields: [r.name, r.week, r.highlighted, r.highlightNote], cache: { tags: ["reports"] } });
  const roster = await getRoster();
  const out = new Map<string, Highlight[]>();
  for (const row of rows) {
    const week = weekNumbers([row.fields[r.week]])[0] ?? 0;
    const notes = str(row.fields[r.highlightNote]).split("\n");
    for (const id of ids(row.fields[r.highlighted])) {
      const name = roster.fellows.find((f) => f.id === id)?.name ?? "";
      const line = notes.find((l) => name && l.startsWith(`${name}: `));
      out.set(id, [...(out.get(id) ?? []), { week, by: str(row.fields[r.name]), note: line ? line.slice(name.length + 2) : "" }]);
    }
  }
  return out;
}
