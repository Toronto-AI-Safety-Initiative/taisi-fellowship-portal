import { headers } from "next/headers";
import Link from "next/link";
import CopyLink from "@/components/CopyLink";
import { redirect } from "next/navigation";
import AdminContent from "@/components/admin/Content";
import ContentModes from "@/components/admin/ContentModes";
import ReadingsOverview from "@/components/admin/ReadingsOverview";
import AdminFeedback from "@/components/admin/Feedback";
import AdminLinks from "@/components/admin/Links";
import Menu from "@/components/Menu";
import Reload from "@/components/Reload";
import TopBar from "@/components/TopBar";
import AdminInbox from "@/components/admin/Inbox";
import People from "@/components/admin/People";
import Planner from "@/components/admin/Planner";
import ScheduleAdmin from "@/components/admin/ScheduleAdmin";
import Sessions from "@/components/admin/Sessions";
import TabMenu from "@/components/admin/TabMenu";
import RequestList from "@/components/RequestList";
import { describe, getRequests, isOpen, recent } from "@/lib/requests";
import { dateOf, torontoToday } from "@/lib/schedule";
import { fromSlots, parseTimetable } from "@/lib/availability";
import { planFromDraft, planFromRoster } from "@/lib/plan";
import { getAccounts, getAnnouncement, getBackgrounds, getNamedFeedback, getSentEmails, getContent, getFeedback, getFinalSurveys, getPeopleActivity, getChanges, getHighlights, getPlannerData, getReadingLogStats, getReminders, getSignupRequests, getRoster, getSettings, getViewer, getVisits, liveContent } from "@/lib/data";
import { CAPACITY, SETTINGS } from "@/lib/schema";
import { guidesKey } from "@/lib/auth";

export const metadata = { title: "Admin | TAISI Fellowship Portal" };

const MAIN_TABS = [
  ["people", "People"],
  ["sessions", "Sessions"],
  ["feedback", "Feedback"],
  ["content", "Readings and guides"],
  ["inbox", "Inbox"],
] as const;
// Used less often, so they sit behind the "+" at the end of the tabs.
const MORE_TABS = [
  ["plan", "Make cohorts"],
  ["links", "Links"],
] as const;
const TABS = [...MAIN_TABS, ...MORE_TABS];

export default async function Admin({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  if (viewer.account.role !== "admin") redirect("/");
  const requested = (await searchParams).tab;
  const tab = TABS.some(([key]) => key === requested) ? requested! : "people";
  const roster = await getRoster();
  const unassigned = roster.fellows.filter((f) => !f.cohortIds.length && !f.status).length;
  // Requests waiting for a decision, shown as a red count on the Sessions tab.
  // and facilitators who can't make a session.
  const waiting =
    (await getRequests()).filter((r) => r.status === "Pending" || r.status === "Waiting").length +
    (await getChanges()).filter((c) => c.kind === "Can't facilitate" && c.status === "Pending").length;

  let body: React.ReactNode;
  if (tab === "people") {
    const [highlights, sessionRequests, requests, activity, visits, backgrounds, sent, named] = await Promise.all([
      getHighlights(),
      getRequests(),
      getSignupRequests(),
      getPeopleActivity(),
      getVisits(),
      getBackgrounds(),
      getSentEmails(),
      getNamedFeedback(),
    ]);
    const cohortLabel = (id: string) => roster.cohorts.find((c) => c.id === id)?.label ?? "another cohort";
    const peopleToday = torontoToday();
    const row = (p: (typeof roster.fellows)[number] | (typeof roster.facilitators)[number]) => {
      const fellow = p.role === "fellow" ? (p as (typeof roster.fellows)[number]) : null;
      return {
        id: p.id,
        role: p.role as "fellow" | "facilitator",
        name: p.name,
        email: fellow?.email || p.emails[0] || "",
        discord: p.discord ?? "",
        account: activity.accounts.get(p.id)?.email ?? "",
        confirmed: fellow?.confirmed ?? false,
        status: fellow?.status ?? "",
        statusReason: fellow?.statusReason ?? "",
        attendance: fellow?.attendance ?? {},
        cohortId: fellow?.cohortIds[0] ?? "",
        visited: Object.fromEntries(visits.filter((v) => v.fellowId === p.id).map((v) => [v.week, cohortLabel(v.cohortId)])),
        moves: visits.filter((v) => v.fellowId === p.id && v.planned).map((v) => ({ week: v.week, cohortId: v.cohortId, label: cohortLabel(v.cohortId) })),
        sent: sent.get(p.id) ?? [],
        highlights: highlights.get(p.id) ?? [],
        feedback: fellow?.feedbackWeeks ?? [],
        answers: Object.fromEntries((fellow?.feedbackWeeks ?? []).map((w) => [w, named.get(`${p.name.trim().toLowerCase()}|${w}`) ?? null])),
        // Facilitators: each of their cohorts' sessions so far, by week, with
        // the substitute's name when someone else led it ("" when they did).
        led: fellow
          ? undefined
          : Object.fromEntries(
              roster.cohorts
                .filter((c) => p.cohortIds.includes(c.id))
                .map((c) => [c.id, Object.fromEntries(c.sessions.filter((s) => s.date && s.date <= peopleToday).map((s) => [s.week, s.sub]))]),
            ),
      };
    };
    // In each cohort: facilitators, then fellows, anyone who left last.
    const members = (facilitators: typeof roster.facilitators, fellows: typeof roster.fellows) => [
      ...facilitators.map(row),
      ...[...fellows].sort((x, y) => Number(!!x.status) - Number(!!y.status) || x.name.localeCompare(y.name)).map(row),
    ];
    const unplaced = members(
      roster.facilitators.filter((f) => !f.cohortIds.some((id) => roster.cohorts.some((c) => c.id === id))),
      roster.fellows.filter((f) => !roster.cohorts.some((c) => c.id === f.cohortIds[0])),
    );
    body = (
      <People
        extraStats={peopleStats(roster, sessionRequests, torontoToday()).metrics}
        attendanceWeeks={peopleStats(roster, sessionRequests, torontoToday()).weeks}
        requests={requests}
        facilitatorList={roster.facilitators.map((f) => ({ id: f.id, name: f.name }))}
        backgrounds={Object.fromEntries(backgrounds)}
        candidates={[...roster.fellows, ...roster.facilitators]
          .filter((p) => !activity.accounts.has(p.id))
          .map((p) => ({
            id: p.id,
            role: p.role as "fellow" | "facilitator",
            name: p.name,
            detail: p.cohortIds.map((id) => roster.cohorts.find((c) => c.id === id)?.label).filter(Boolean).join(", ") || p.emails[0] || "",
          }))}
        groups={[
          ...roster.cohorts.map((c) => ({
            id: c.id,
            cohort: c,
            label: c.label,
            meeting: [c.meeting.day, c.meeting.start && c.meeting.end ? `${c.meeting.start} to ${c.meeting.end}` : ""].filter(Boolean).join(" "),
            people: members(
              roster.facilitators.filter((f) => c.facilitatorIds.includes(f.id)),
              roster.fellows.filter((f) => f.cohortIds[0] === c.id),
            ),
          })),
          ...(unplaced.length ? [{ id: "", label: "Not in a cohort", meeting: "", people: unplaced }] : []),
        ]}
      />
    );
  } else if (tab === "sessions") {
    const [visits, requests, changes, named] = await Promise.all([getVisits(), getRequests(), getChanges(), getNamedFeedback()]);
    const sessionAnswers = (f: (typeof roster.fellows)[number]) =>
      Object.fromEntries(f.feedbackWeeks.map((w) => [w, named.get(`${f.name.trim().toLowerCase()}|${w}`) ?? null]));
    const today = torontoToday();
    // New requests first; ones already approved, noted or declined fold away
    // beneath them (or show plainly when nothing is waiting).
    const shown = requests.filter((r) => recent(r, today));
    const ctx = { fellows: roster.fellows, cohorts: roster.cohorts, visits, requests };
    const waiting = shown.filter(isOpen);
    const settled = shown.filter((r) => !isOpen(r));
    const settledList = <RequestList admin capacity={CAPACITY} empty="No requests yet." rows={describe(settled, ctx, () => true)} />;
    body = (
      <>
      <section className="mb-8">
        <h2 className="mb-2 text-[16px] font-semibold">Requests to miss or switch a session</h2>
        {waiting.length > 0 ? (
          <>
            <RequestList admin capacity={CAPACITY} empty="" rows={describe(waiting, ctx, () => true)} />
            {settled.length > 0 && (
              <details className="mt-3">
                <summary className="cursor-pointer text-[13.5px] font-semibold text-text-secondary hover:text-accent">Approved and noted ({settled.length})</summary>
                <div className="mt-2">{settledList}</div>
              </details>
            )}
          </>
        ) : (
          settledList
        )}
      </section>
      <ScheduleAdmin
        today={today}
        changes={changes}
        facilitators={roster.facilitators.map((f) => ({ id: f.id, name: f.name }))}
        cohorts={roster.cohorts.map((c) => ({ id: c.id, label: c.label, facilitators: c.facilitatorNames.join(", "), sessions: c.sessions }))}
      />
      <Sessions
        today={torontoToday()}
        cohorts={roster.cohorts.map((c) => ({
          id: c.id,
          label: c.label,
          facilitators: c.facilitatorNames.join(", "),
          sessions: Object.fromEntries(
            c.sessions.map((s) => [s.week, { date: s.date, time: s.start && s.end ? `${s.start} to ${s.end}` : s.start, sub: s.sub, moved: s.moved }]),
          ),
        }))}
        fellows={roster.fellows
          .filter((f) => !f.status && roster.cohorts.some((c) => c.id === f.cohortIds[0]))
          .map((f) => ({ id: f.id, name: f.name, home: f.cohortIds[0], attendance: f.attendance, feedback: f.feedbackWeeks, answers: sessionAnswers(f) }))}
        visits={visits.map((v) => ({ fellowId: v.fellowId, cohortId: v.cohortId, week: v.week, planned: v.planned }))}
      />
      </>
    );
  } else if (tab === "feedback") {
    const [feedback, content, final] = await Promise.all([getFeedback(), getContent(), getFinalSurveys()]);
    body = (
      <AdminFeedback
        {...feedback}
        final={final}
        cohorts={roster.cohorts.map((c) => ({ id: c.id, name: c.label }))}
        readings={[...new Map([...liveContent(content, true).readings, ...content.readings].map((r) => [r.id, { id: r.id, title: r.title, week: r.week }])).values()]}
      />
    );
  } else if (tab === "content") {
    const [content, logs] = await Promise.all([getContent(), getReadingLogStats()]);
    body = (
      <ContentModes
        overview={
          <ReadingsOverview
            readings={content.readings}
            logs={logs}
            people={Object.fromEntries([...roster.fellows, ...roster.facilitators].map((p) => [p.id, p.name]))}
          />
        }
        editor={<AdminContent weeks={content.weeks} readings={content.readings} />}
      />
    );
  } else if (tab === "inbox") {
    const [reminders, accounts] = await Promise.all([getReminders(), getAccounts()]);
    body = (
      <AdminInbox
        reminders={reminders.map((r) => ({ ...r, done: accounts.filter((a) => a.dismissed.includes(r.id)).length }))}
        cohorts={roster.cohorts.map((c) => ({ id: c.id, name: c.label }))}
      />
    );
  } else if (tab === "plan") {
    const planner = await getPlannerData();
    // Fellows who dropped out or declined stay out of the planner.
    const activeRoster = { ...roster, fellows: roster.fellows.filter((f) => !f.status) };
    const plannerFellows = activeRoster.fellows
      .map((f) => ({ id: f.id, name: f.name, timetable: f.timetable, availability: parseTimetable(f.timetable), ...(planner.profiles.get(f.id) ?? { major: "", year: "", track: "", prior: "", hopes: "", ml: "", links: "", resume: [] }) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    body = (
      <Planner
        fellows={plannerFellows}
        facilitators={planner.facilitators.map((f) => ({ id: f.id, name: f.name, preferences: f.preferences, comments: f.comments, availability: fromSlots(f.slots) }))}
        storedNumbers={Object.fromEntries(roster.cohorts.map((c) => [c.id, c.groupName]))}
        initial={planFromDraft(planner.draft, activeRoster)}
        airtable={planFromRoster(activeRoster)}
      />
    );
  } else {
    const settings = await getSettings();
    const host = (await headers()).get("host") ?? "fellowship.taisi.ca";
    body = (
      <>
        <AdminLinks
          // Each cohort has its own doc now (below), so the old fellowship-wide
          // Shared doc is no longer offered here.
          settings={SETTINGS.filter((s) => s.name !== "Shared doc").map((s) => ({ name: s.name, help: s.help, url: settings[s.name] }))}
          cohorts={roster.cohorts.map((c) => ({ id: c.id, label: c.label, doc: c.sessionDoc }))}
          announcement={await getAnnouncement()}
        />
        <div className="card mt-8 max-w-[760px] space-y-4 p-5">
          <p className="text-[14px] text-text-secondary">
            Public links, no sign-in needed. The curriculum page shows the published weeks and readings of both tracks, as tabs; the confirmation form saves to the
            Confirmation Form table.
          </p>
          <div>
            <p className="text-[13px] font-semibold">Confirmation form</p>
            <CopyLink url={`https://${host}/confirm`} />
          </div>
          <div>
            <p className="text-[13px] font-semibold">Curriculum</p>
            <CopyLink url={`https://${host}/curriculum`} />
          </div>
          <div>
            <p className="text-[13px] font-semibold">Curriculum and facilitator guides (private)</p>
            <CopyLink url={`https://${host}/guides/${guidesKey()}`} />
          </div>
        </div>
      </>
    );
  }

  // Make cohorts uses the whole width of the window.
  const width = tab === "plan" ? "max-w-[1800px]" : "max-w-[1200px]";

  return (
    <>
      <TopBar
        title="admin"
        subtitle={`${roster.fellows.length} fellows · ${roster.cohorts.length} cohorts${unassigned ? ` · ${unassigned} not in a cohort` : ""}`}
      >
        <span className="hidden px-2 text-[13px] text-muted xl:inline">{viewer.account.email}</span>
        <Reload />
        <Menu
          items={[
            { label: "Preview as a fellow", href: "/preview/fellow" },
            { label: "Preview as a facilitator", href: "/preview/facilitator" },
          ]}
        />
      </TopBar>
      <nav aria-label="Admin sections">
        <div className={`mx-auto flex flex-wrap items-center gap-1 px-4 pt-5 sm:px-6 ${width}`}>
          {MAIN_TABS.map(([key, label]) => (
            <Link
              key={key}
              href={`/admin?tab=${key}`}
              scroll={false}
              aria-current={tab === key ? "page" : undefined}
              className={`relative shrink-0 rounded-[10px] px-3 py-1.5 text-[14px] font-semibold ${tab === key ? "bg-accent text-white" : "text-text-secondary hover:text-accent"}`}
            >
              {label}
              {key === "sessions" && waiting > 0 && (
                <span
                  aria-label={`${waiting} ${waiting === 1 ? "request" : "requests"} waiting`}
                  title={`${waiting} ${waiting === 1 ? "request" : "requests"} waiting for a decision`}
                  className="absolute -top-1.5 -right-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 text-[11px] leading-none font-bold text-white ring-2 ring-paper"
                >
                  {waiting}
                </span>
              )}
            </Link>
          ))}
          <TabMenu tabs={MORE_TABS} current={tab} />
          {/* A tab can put its own actions here, beside the tabs. */}
          <div id="tab-actions" className="ml-auto flex shrink-0 items-center gap-3 pl-4" />
        </div>
      </nav>
      <main className={`mx-auto px-4 pt-6 sm:px-6 ${width} ${tab === "plan" ? "pb-28 lg:pb-0" : "pb-28"}`}>{body}</main>
    </>
  );
}

// Numbers an admin can add to the top of the People tab, and the attendance
// chart. A session counts once it has happened: before today, or today if
// the fellow is already marked for it. Unmarked people are counted apart, so
// a session that hasn't happened or hasn't been marked doesn't read as
// absence.
const CAME = ["Fully present", "Left early", "Attended different cohort"];
function peopleStats(roster: Awaited<ReturnType<typeof getRoster>>, requests: Awaited<ReturnType<typeof getRequests>>, today: string) {
  const active = roster.fellows.filter((f) => !f.status);
  const inCohort = active.flatMap((f) => {
    const c = roster.cohorts.find((x) => x.id === f.cohortIds[0]);
    return c?.sessions.length ? [{ f, first: c }] : [];
  });
  type State = "came" | "absent" | "unmarked" | "upcoming";
  const stateOf = (f: (typeof active)[number], first: (typeof roster.cohorts)[number], w: number): State => {
    const date = dateOf(first, w) ?? "";
    const mark = f.attendance[w] ?? "";
    const held = date < today || (date === today && mark !== "" && mark !== "Absent with warning");
    if (!held) return "upcoming";
    return CAME.includes(mark) ? "came" : mark ? "absent" : "unmarked";
  };
  // Each fellow's latest session that has happened.
  const latest = inCohort.flatMap(({ f, first }) => {
    const w = [...WEEK_SESSIONS].reverse().find((n) => stateOf(f, first, n) !== "upcoming");
    return w ? [{ f, first, w, state: stateOf(f, first, w) }] : [];
  });
  const came = latest.filter((x) => x.state === "came").length;
  const unmarked = latest.filter((x) => x.state === "unmarked").length;
  const noWord = latest.filter(({ f, w }) => f.attendance[w] === "Absent without warning").length;
  const feedback = latest.filter(({ f, w }) => f.feedbackWeeks.includes(w)).length;
  const open = requests.filter((r) => r.status === "Pending" || r.status === "Waiting");
  const weeks = WEEK_SESSIONS.map((w) => {
    const counts = { came: 0, absent: 0, unmarked: 0, upcoming: 0 };
    for (const { f, first } of inCohort) counts[stateOf(f, first, w)]++;
    return { week: w, ...counts };
  });
  return {
    metrics: [
      { key: "active", value: String(active.length), label: "fellows in the fellowship" },
      { key: "cohorts", value: String(roster.cohorts.length), label: "cohorts" },
      { key: "unplaced", value: String(active.filter((f) => !roster.cohorts.some((c) => c.id === f.cohortIds[0])).length), label: "fellows not in a cohort" },
      {
        key: "came",
        value: `${came} of ${latest.length - unmarked}`,
        label: `came to their latest session${unmarked ? ` · ${unmarked} not marked yet` : ""}`,
      },
      { key: "noWord", value: String(noWord), label: "absent without warning at their latest session" },
      { key: "feedback", value: `${feedback} of ${latest.length}`, label: "sent feedback on their latest session" },
      { key: "openRequests", value: String(open.length), label: "session requests waiting for a decision" },
      { key: "permanentRequests", value: String(open.filter((r) => r.kind === "Permanent change").length), label: "asking to change cohort" },
      { key: "attendanceChart", value: "", label: "Attendance by week (chart)" },
    ],
    weeks,
  };
}
const WEEK_SESSIONS = [1, 2, 3, 4, 5, 6];
