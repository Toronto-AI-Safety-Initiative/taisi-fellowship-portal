import Link from "next/link";
import { redirect } from "next/navigation";
import Attendance from "@/components/Attendance";
import CohortPeople from "@/components/CohortPeople";
import FeedbackButtons from "@/components/FeedbackForms";
import FacilitatorFeedback from "@/components/FacilitatorFeedback";
import FacilitatorGuide from "@/components/FacilitatorGuide";
import { FinalFeedbackStart } from "@/components/FinalFeedback";
import PanelGrid, { PinIcon } from "@/components/PanelGrid";
import Inbox from "@/components/Inbox";
import Markdown from "@/components/Markdown";
import { MemoBox, MemoEditor } from "@/components/Memo";
import Menu from "@/components/Menu";
import Reload from "@/components/Reload";
import NextMeeting from "@/components/NextMeeting";
import { NextWeek, NextWeekLink } from "@/components/NextWeek";
import NotesPanel from "@/components/NotesPanel";
import Onboarding, { FeedbackTodo } from "@/components/Onboarding";
import PortalLayout from "@/components/PortalLayout";
import Readings from "@/components/Readings";
import PreviewFrame from "@/components/PreviewFrame";
import TopBar from "@/components/TopBar";
import { trackShort } from "@/lib/plan";
import WeekMenu from "@/components/WeekMenu";
import {
  DEMO_FELLOWS,
  getBackgrounds,
  getContent,
  getFacilitatorFeedback,
  getInbox,
  confirmEditable,
  getMemo,
  getNote,
  getReadingLogs,
  getReportWeeks,
  getRoster,
  getSettings,
  getAnnouncementsFor,
  getChanges,
  getNamedFeedback,
  getViewer,
  getVisits,
  forCohort,
  forTrack,
  finalSurveySent,
  liveContent,
  weekForTrack,
  type Cohort,
  type Fellow,
  type Reading,
  type ReadingLog,
  type Visit,
  type Week,
} from "@/lib/data";
import { confirmationFor } from "@/lib/confirmations";
import TrackSwitch from "@/components/TrackSwitch";
import Announcement from "@/components/Announcement";
import PreviewPicker from "@/components/PreviewPicker";
import RequestList from "@/components/RequestList";
import { describe, getRequests, headcounts, isOpen, recent, sentAt, sessionLine, type SessionRequest } from "@/lib/requests";
import { dateOf, latestWeekOf, opensOnFor, sessionOf, shortDate, torontoToday } from "@/lib/schedule";
import { ATTENDANCE_FIELDS, CAPACITY, CONFIRM, CURRICULA, WEEK_NUMBERS } from "@/lib/schema";

type Params = { week?: string; cohort?: string; tab?: string; pin?: string };

// Opens on the cohort's current week unless another week is picked.
// "Technical track" -> "Technical curriculum".
const curriculumLabel = (title: string) => title.replace(/ track$/, " curriculum");
const trackName = (title: string) => title.replace(/ track$/, "").toLowerCase();

function pickWeek(requested: string | undefined, available: number[], current: number | null) {
  const asked = requested !== undefined ? Number(requested) : NaN;
  if (available.includes(asked)) return asked;
  if (current !== null && available.includes(current)) return current;
  const earlier = available.filter((n) => current === null || n <= current);
  return earlier.at(-1) ?? available[0] ?? 0;
}

export default async function Portal({ searchParams }: { searchParams: Promise<Params> }) {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  const params = await searchParams;
  // Admins land on /admin, and can open any cohort's page from there.
  const isAdmin = viewer.account.role === "admin";
  if (isAdmin && !params.cohort) redirect("/admin");
  const isFellow = viewer.account.role === "fellow";
  const [content, roster, settings, inbox, visits, confirmation, announcements] = await Promise.all([
    getContent(),
    getRoster(),
    getSettings(),
    getInbox(viewer),
    getVisits(),
    // Previews stand in for a fellow, so there's nothing of theirs to find.
    isFellow && !viewer.preview ? confirmationFor(viewer.person as Fellow, viewer.account.email) : null,
    getAnnouncementsFor(viewer.person.id),
  ]);

  const cohort = isFellow
    ? viewer.cohorts[0] ?? null
    : viewer.cohorts.find((c) => c.id === params.cohort) ?? viewer.cohorts[0] ?? null;
  // Everyone sees each week as last published for their cohort's track.
  // Facilitators also see weeks not yet published, from the draft, so they
  // can prepare.
  const live = liveContent(content, !isFellow, cohort?.track ?? "");
  // Each track can have its own title and intro for a week. Fellows get a
  // week from the day of their cohort's session before it.
  // A fellow moved to another cohort for a week gets it on whichever
  // schedule opens it first. Previews can open locked weeks, still marked.
  const today = torontoToday();
  const hostFor = (n: number) => {
    const v = isFellow ? visits.find((x) => x.fellowId === viewer.person.id && x.week === n) : undefined;
    return v ? roster.cohorts.find((c) => c.id === v.cohortId) : undefined;
  };
  const opens = (n: number) => {
    if (!isFellow || !cohort) return null;
    const dates = [opensOnFor(cohort, n), hostFor(n) ? opensOnFor(hostFor(n)!, n) : null];
    if (dates.includes(null)) return null;
    return (dates as string[]).sort()[0];
  };
  const locked = (n: number) => (opens(n) ?? "") > today;
  const visible = live.weeks.map((w) => weekForTrack(w, cohort?.track ?? "")).filter((w) => viewer.preview || !locked(w.number));
  const available = visible.map((w) => w.number);
  const current = cohort?.currentWeek ?? null;
  const week = pickWeek(params.week, available, current);
  const weekInfo = visible.find((w) => w.number === week);
  // Readings for the cohort's track (and those for every track).
  const readings = live.readings.filter((r) => r.week === week && forTrack(r, cohort?.track ?? "") && forCohort(r, cohort?.id ?? ""));
  // Each track's cohorts can also read the week as the other track has it.
  const own = CURRICULA.find((c) => c.track === cohort?.track);
  const otherTrack = own && CURRICULA.find((c) => c.track !== own.track);
  const otherLive = otherTrack ? liveContent(content, !isFellow, otherTrack.track) : null;
  const otherRaw = otherLive?.weeks.find((w) => w.number === week);
  const otherWeek = otherRaw && otherTrack ? weekForTrack(otherRaw, otherTrack.track) : null;
  const otherReadings = otherLive && otherTrack ? otherLive.readings.filter((r) => r.week === week && forTrack(r, otherTrack.track) && forCohort(r, cohort?.id ?? "")) : [];
  // Weeks both tracks share (the same text and readings) get no switch.
  const same =
    !!weekInfo &&
    !!otherWeek &&
    weekInfo.title === otherWeek.title &&
    weekInfo.goals === otherWeek.goals &&
    weekInfo.nextWeek === otherWeek.nextWeek &&
    readings.map((r) => r.id).join() === otherReadings.map((r) => r.id).join();
  const other =
    own && otherTrack && otherWeek && !same
      ? {
          ownLabel: curriculumLabel(own.title),
          label: curriculumLabel(otherTrack.title),
          warning: `You are in the ${trackName(own.title)} cohort. These are the readings for the ${trackName(otherTrack.title)} cohort.`,
          week: otherWeek,
          readings: otherReadings,
        }
      : null;
  // Fellows who dropped out or declined stay listed for their facilitator,
  // after everyone else, marked as not participating.
  let members = cohort
    ? roster.fellows.filter((f) => f.cohortIds.includes(cohort.id)).sort((a, b) => Number(!!a.status) - Number(!!b.status) || a.name.localeCompare(b.name))
    : [];
  // The local facilitator demo fills an empty cohort with stand-in names so
  // the attendance screen can be tried.
  if (!isFellow && viewer.account.id === "demo" && !members.length) members = DEMO_FELLOWS;

  // Facilitators can pin any of the week's tabs (`?pin=guide,readings`), and
  // pinned ones stay open as tiles beside whichever tab they open.
  const TAB_NAMES = ["guide", "attendance", "readings", "people", "feedback"];
  const tab = TAB_NAMES.includes(params.tab ?? "") ? params.tab! : "guide";
  const pins = [...new Set((params.pin ?? "").split(","))].filter((p) => TAB_NAMES.includes(p));
  const href = (w: number, t = tab, c = cohort?.id, p = pins) =>
    isFellow ? `/?week=${w}` : `/?${new URLSearchParams({ ...(c && { cohort: c }), week: String(w), tab: t, ...(p.length && { pin: p.join(",") }) })}`;
  const tabs = WEEK_NUMBERS.map((n) => {
    const w = visible.find((x) => x.number === n);
    // Locked and unpublished weeks still show their topic to fellows.
    // Facilitators see "Coming soon" on weeks not released yet, and can open
    // them once there's something to prepare from.
    const draft = content.weeks.find((x) => x.number === n);
    const opening = locked(n) ? opens(n) : null;
    const unreleased = !isFellow && !!w?.draft;
    const hasContent = !!w && (!!w.goals.trim() || !!w.guide.trim() || live.readings.some((r) => r.week === n));
    return {
      number: n,
      title: w?.title ?? (draft ? weekForTrack(draft, cohort?.track ?? "").title : ""),
      available: !!w && (!unreleased || hasContent),
      soon: unreleased,
      locked: !!opening,
      href: href(n),
      opens: opening ? shortDate(opening) : "",
    };
  });

  // The feedback button's check is for the cohort's current session week.
  const sessionWeeks = Object.keys(ATTENDANCE_FIELDS).map(Number);
  // The week of the most recent session (with the cohort a fellow is visiting
  // that week, if any), else the cohort's current week.
  const lastSession = cohort ? latestWeekOf(cohort, today) : null;
  const sessionNow = lastSession !== null ? latestWeekOf(hostFor(lastSession) ?? cohort!, today) : null;
  const latestWeek =
    sessionNow !== null && sessionWeeks.includes(sessionNow)
      ? sessionNow
      : current !== null && sessionWeeks.includes(current)
        ? current
        : sessionWeeks.includes(week)
          ? week
          : 1;
  // Facilitators' session report opens on this week's session, or the next
  // one once this week's has passed. Fellows' feedback opens on their latest.
  const upcomingWeek = cohort ? sessionWeeks.find((n) => (dateOf(cohort, n) ?? "") >= today) ?? sessionWeeks.at(-1)! : latestWeek;
  const feedbackWeek = isFellow ? latestWeek : upcomingWeek;
  // Week 6's feedback is the end of fellowship feedback.
  const finalSent = isFellow ? await finalSurveySent(viewer.person.id) : false;
  const sent = isFellow
    ? feedbackWeek === 6
      ? finalSent
      : (viewer.person as Fellow).feedbackWeeks.includes(feedbackWeek)
    : cohort && !isAdmin
      ? (await getReportWeeks(cohort.id, viewer.person.name)).includes(feedbackWeek)
      : false;
  const doc = cohort?.sessionDoc || settings["Shared doc"];

  const memo = cohort ? await getMemo(cohort.id, week) : { text: "", author: "" };

  // A fellow's upcoming sessions, with every other cohort meeting that week
  // and how full each is, for "Miss or switch a session".
  let switcher: Parameters<typeof FeedbackButtons>[0]["switcher"];
  if (isFellow && cohort) {
    const requests = await getRequests();
    const switchWeeks = sessionWeeks.flatMap((n) => {
      const date = dateOf(cohort, n);
      if (!date || date < today) return [];
      const counts = headcounts(roster.cohorts, roster.fellows, visits, requests, n);
      const zero = { expected: 0, joining: 0, leaving: 0 };
      return [
        {
          week: n,
          label: `Week ${n} · ${shortDate(date)}`,
          own: { name: cohortName(cohort), line: sessionLine(cohort, n), ...(counts.get(cohort.id) ?? zero) },
          options: roster.cohorts
            .filter((c) => c.id !== cohort.id && dateOf(c, n))
            .sort((a, b) => (dateOf(a, n) ?? "").localeCompare(dateOf(b, n) ?? "") || a.meeting.start.localeCompare(b.meeting.start))
            .map((c) => ({
              id: c.id,
              name: cohortName(c),
              line: sessionLine(c, n),
              track: c.track ? trackShort(c.track) : "",
              // Sessions that already happened that week are listed, greyed out.
              finished: (dateOf(c, n) ?? "") < today,
              ...(counts.get(c.id) ?? zero),
            })),
        },
      ];
    });
    switcher = {
      capacity: CAPACITY,
      weeks: switchWeeks,
      requests: requests
        .filter((r) => r.fellowId === viewer.person.id && r.status !== "Withdrawn" && r.kind !== "Permanent change" && switchWeeks.some((x) => x.week === r.week))
        .map((r) => {
          const to = roster.cohorts.find((c) => c.id === r.toId);
          const toDate = to ? dateOf(to, r.week) : null;
          return { id: r.id, week: r.week, status: r.status, kind: r.kind, toName: to ? cohortName(to) : "", toWhen: toDate ? `Week ${r.week} · ${shortDate(toDate)}` : "", reason: r.reason, sent: sentAt(r.created) };
        }),
    };
  }
  // "Change cohort": every other cohort, with how many fellows it has, and
  // their latest request to move for good.
  let cohortChange: Parameters<typeof FeedbackButtons>[0]["cohortChange"];
  let permanent: { toName: string; status: string } | null = null;
  if (isFellow && cohort) {
    const latest = (await getRequests())
      .filter((r) => r.fellowId === viewer.person.id && r.kind === "Permanent change" && r.status !== "Withdrawn")
      .sort((a, b) => b.created.localeCompare(a.created))[0];
    const toOf = (id: string) => roster.cohorts.find((c) => c.id === id);
    const recentEnough = latest && (latest.status === "Pending" || Date.now() - Date.parse(latest.decidedAt || latest.created) < 14 * 864e5);
    cohortChange = {
      current: cohortName(cohort),
      capacity: CAPACITY,
      request: latest && recentEnough ? { id: latest.id, status: latest.status, toName: toOf(latest.toId) ? cohortName(toOf(latest.toId)!) : "another cohort", reason: latest.reason, sent: sentAt(latest.created) } : null,
      options: roster.cohorts
        .filter((c) => c.id !== cohort.id)
        .map((c) => ({
          id: c.id,
          name: cohortName(c),
          line: [meetingTime(c), c.location].filter(Boolean).join(", "),
          track: c.track ? trackShort(c.track) : "",
          members: roster.fellows.filter((f) => !f.status && f.cohortIds[0] === c.id).length,
        })),
    };
    if (cohortChange.request) permanent = { toName: cohortChange.request.toName, status: cohortChange.request.status };
  }
  // A preview of a real facilitator doesn't show their private notes or edits.
  // A facilitator's "Can't make a session": their own cohorts' upcoming
  // sessions, and what they've asked before and what came of it.
  let away: Parameters<typeof FeedbackButtons>[0]["away"];
  if (!isFellow && !isAdmin) {
    const own = viewer.cohorts.filter((c) => viewer.person.cohortIds.includes(c.id));
    const changes = await getChanges();
    away = {
      cohorts: own.map((c) => ({ id: c.id, label: c.label, sessions: c.sessions.filter((s) => s.date >= today).map((s) => ({ week: s.week, date: s.date })) })),
      facilitators: roster.facilitators.filter((f) => f.id !== viewer.person.id).map((f) => ({ id: f.id, name: f.name })),
      requests: changes
        .filter((r) => r.kind === "Can't facilitate" && r.facilitatorIds.includes(viewer.person.id))
        .flatMap((r) => {
          const c = roster.cohorts.find((x) => x.id === r.cohortIds[0]);
          const s = c && sessionOf(c, r.week);
          if (!c || !s || s.date < today) return [];
          const outcome = r.status !== "Approved" ? "" : s.sub ? `${s.sub} is filling in.` : s.moved ? `Moved to ${shortDate(s.date)}, ${clock(s.start)}.` : "";
          return [{ id: r.id, cohort: c.label, week: r.week, status: r.status, outcome, note: r.note }];
        }),
    };
  }
  const [logs, note] = isAdmin || viewer.preview
    ? [[], { notes: "", guide: "" }]
    : await Promise.all([getReadingLogs(viewer.person.id), getNote(viewer.person.id, week)]);

  // "Priya's dashboard". Previews and admins looking at a cohort's page
  // don't have a person of their own, so theirs is named for the cohort's
  // facilitator.
  // A fellow moved to another cohort for a week meets with that cohort, so
  // the top bar shows its next meeting while that's their current week.
  const visitFor = (w: number | null) => (isFellow ? visits.find((v) => v.fellowId === viewer.person.id && v.week === w) : undefined);
  const hostOf = (v: Visit | undefined) => (v ? roster.cohorts.find((c) => c.id === v.cohortId) : undefined);
  const visitingNow = hostOf(visitFor(current));
  const meetingWith = visitingNow ?? cohort;
  const visiting = hostOf(visitFor(week));

  const owner = viewer.preview || isAdmin ? cohort?.facilitatorNames[0] ?? "" : viewer.person.name;
  const dashboardName = owner ? `${owner.split(" ")[0]}'s dashboard` : "Your dashboard";

  return (
    <>
      {viewer.preview && <PreviewFrame />}
      <TopBar
        title={dashboardName}
        track={cohort?.track ? trackShort(cohort.track) : undefined}
        role={isAdmin ? "admin" : isFellow ? "fellow" : "facilitator"}
        subtitle={
          viewer.preview
            ? `Preview as ${viewer.person.name.startsWith("Preview ") ? `a ${isFellow ? "fellow" : "facilitator"}` : viewer.person.name}. Nothing here is saved.`
            : isAdmin
            ? "Admin view of this cohort's page"
            : isFellow
              ? cohort?.facilitatorNames.length
                ? `with ${cohort.facilitatorNames.join(" and ")}`
                : undefined
              : "Facilitator"
        }
      >
        {meetingWith && (
          <NextMeeting
            sessions={
              // A fellow visiting another cohort this week: that cohort's
              // session, then their own after it.
              visitingNow && cohort
                ? [...visitingNow.sessions.filter((s) => s.week === current), ...cohort.sessions.filter((s) => current !== null && s.week > current)]
                : meetingWith.sessions
            }
            location={meetingWith.location}
            address={meetingWith.address}
            oneTime={visitingNow ? cohortName(visitingNow) : ""}
          />
        )}
        {viewer.preview && viewer.account.role === "facilitator" && viewer.account.personId && !viewer.account.personId.startsWith("demo") && (
          <PreviewPicker
            current={viewer.account.personId}
            base="/preview/facilitator?as="
            fallback="a facilitator"
            items={roster.facilitators
              .map((f) => ({ id: f.id, name: f.name, detail: roster.cohorts.filter((c) => f.cohortIds.includes(c.id)).map(cohortName).join(", ") }))
              .sort((a, b) => a.name.localeCompare(b.name))}
          />
        )}
        {/* A stand-in fellow can be put in any cohort. */}
        {viewer.preview && isFellow && (
          <PreviewPicker
            current={cohort?.id ?? ""}
            base="/preview/fellow?cohort="
            fallback="a cohort"
            items={roster.cohorts.map((c) => ({ id: c.id, name: cohortName(c), detail: [c.track && trackShort(c.track), meetingTime(c)].filter(Boolean).join(" · ") }))}
          />
        )}
        {viewer.preview && (
          <a href="/preview/exit" className="btn btn-secondary px-3 py-1.5 text-[13px]">
            Exit preview
          </a>
        )}
        {isAdmin ? (
          <Link href="/admin" className="btn btn-secondary px-3 py-1.5 text-[13px]">
            Back to admin
          </Link>
        ) : (
          <Inbox reminders={inbox} />
        )}
        <Reload />
        {doc ? (
          <a href={doc} target="_blank" rel="noopener noreferrer" className="btn btn-secondary px-3 py-1.5 text-[13px]">
            <DocIcon />
            {/* Just the icon on phones, so the top bar's buttons fit on one row. */}
            <span className="max-sm:sr-only">{cohort?.sessionDoc ? "Cohort doc" : "Shared doc"}</span>
          </a>
        ) : (
          <span
            className="btn btn-secondary cursor-default border-line px-3 py-1.5 text-[13px] text-muted"
            title={isAdmin ? "Add a doc on the admin Cohorts tab" : "No cohort doc yet"}
          >
            <DocIcon />
            <span className="max-sm:sr-only">Cohort doc</span>
          </span>
        )}
        {isAdmin ? (
          <Menu items={[]} />
        ) : (
          <FeedbackButtons
            handbook={!isFellow}
            switcher={switcher}
            cohortChange={cohortChange}
            away={away}
            final={isFellow}
            role={isFellow ? "fellow" : "facilitator"}
            cohortId={cohort?.id ?? null}
            cohorts={
              isFellow
                ? []
                : viewer.cohorts.map((c) => ({
                    id: c.id,
                    label: c.label,
                    fellows: roster.fellows
                      .filter((f) => f.cohortIds.includes(c.id) && !f.status)
                      .sort((a, b) => a.name.localeCompare(b.name))
                      .map((f) => ({ id: f.id, name: f.name })),
                  }))
            }
            week={feedbackWeek}
            weeks={sessionWeeks}
            sent={sent}
            links={{
              session: settings["Session feedback form"],
              anonymous: settings["Anonymous feedback form"],
              report: settings["Facilitator session report"],
            }}
          />
        )}
      </TopBar>

      {!isFellow && viewer.cohorts.length > 1 && (
        <div className="mx-auto flex max-w-[1440px] flex-wrap gap-1.5 px-4 pt-4 sm:px-6">
          {viewer.cohorts.map((c) => (
            <Link
              key={c.id}
              href={href(week, tab, c.id)}
              className={`rounded-full px-3 py-1 text-[13px] font-semibold ${c.id === cohort?.id ? "bg-accent text-white" : "bg-card text-text-secondary ring-1 ring-line hover:text-accent"}`}
            >
              {c.label}
            </Link>
          ))}
        </div>
      )}

      <PortalLayout
        weeks={<WeekMenu weeks={tabs} selected={week} current={current} />}
        notes={isAdmin ? undefined : <NotesPanel key={week} week={week} initial={note.notes} />}
      >
        {/* What they've told us about upcoming sessions, and where each stands. */}
        {isFellow && switcher && (switcher.requests.length > 0 || permanent) && (
          <section className="card mb-5 px-5 py-4">
            <p className="text-[12px] font-semibold tracking-[0.1em] text-muted uppercase">Your session changes</p>
            <ul className="mt-2 space-y-1.5">
              {permanent && (
                <li className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14.5px]">
                  <span>
                    Move to <span className="font-semibold">{permanent.toName}</span> for good
                  </span>
                  <span
                    className={`rounded-full px-2 text-[12px] leading-[20px] font-semibold ${permanent.status === "Approved" ? "bg-live/15 text-live" : permanent.status === "Declined" ? "bg-danger/10 text-danger" : "bg-black/[0.06] text-text-secondary"}`}
                  >
                    {permanent.status === "Pending" ? "Waiting for approval" : permanent.status}
                  </span>
                </li>
              )}
              {switcher.requests
                .slice()
                .sort((a, b) => a.week - b.week)
                .map((r) => {
                  const when = switcher!.weeks.find((x) => x.week === r.week)?.label ?? `Week ${r.week}`;
                  const state =
                    r.status === "Approved"
                      ? { text: "Approved", style: "bg-live/15 text-live" }
                      : r.status === "Declined"
                        ? { text: "Declined", style: "bg-danger/10 text-danger" }
                        : r.status === "Noted"
                          ? null
                          : { text: "Waiting for approval", style: "bg-black/[0.06] text-text-secondary" };
                  return (
                    <li key={r.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14.5px]">
                      <span>
                        {r.toName ? (
                          <>
                            Switch to <span className="font-semibold">{r.toName}</span> for <span className="font-semibold">{r.toWhen || when}</span>
                          </>
                        ) : (
                          <>
                            Can&apos;t make <span className="font-semibold">{when}</span>
                          </>
                        )}
                      </span>
                      {state && <span className={`rounded-full px-2 text-[12px] leading-[20px] font-semibold ${state.style}`}>{state.text}</span>}
                    </li>
                  );
                })}
            </ul>
          </section>
        )}
        {/* Week 6 ends with the end of fellowship feedback, which includes
            that session's feedback. */}
        {isFellow && week === 6 && (
          <section className="card mb-5 border-2 border-accent/25 px-5 py-5">
            <h2 className="text-[19px] font-semibold">End of fellowship feedback</h2>
            <p className="mt-1 text-[14.5px] text-text-secondary">Your week 6 session feedback, and a few questions about the whole fellowship. It takes about 15 minutes.</p>
            <FinalFeedbackStart sent={finalSent} />
          </section>
        )}
        {/* From week 2 on, the one thing to do is the session feedback. */}
        {isFellow && week >= 2 && week < 6 && ATTENDANCE_FIELDS[week] && weekInfo && (
          <section className="card mb-5 px-5 py-4">
            <ul>
              <FeedbackTodo key={week} week={week} sent={(viewer.person as Fellow).feedbackWeeks.includes(week)} ticked={(viewer.person as Fellow).ticked ?? []} />
            </ul>
          </section>
        )}
        {/* The "Get started" checklist belongs to the first weeks. */}
        {isFellow && week <= 1 && (
          <Onboarding
            confirmed={(viewer.person as Fellow).confirmed || !!confirmation}
            initial={confirmation?.answers ?? { name: viewer.person!.name, email: viewer.account.email }}
            editUntil={
              confirmEditable()
                ? new Date(CONFIRM.editUntil).toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric", timeZone: "America/Toronto" })
                : null
            }
            readings={week1Progress(live.readings, logs)}
            ticked={(viewer.person as Fellow).ticked ?? []}
          />
        )}
        {!weekInfo ? (
          <p className="text-[15px] text-muted">Nothing has been posted yet. Check back soon.</p>
        ) : isFellow ? (
          (() => {
            const page = (w: Week, rs: Reading[], key: string, heading = true) => (
              <>
                {heading && <WeekHeading week={w} />}
                {w.nextWeek.trim() && <NextWeekLink />}
                {scheduleNote(visiting ?? cohort, week) && <Callout>{scheduleNote(visiting ?? cohort, week)}</Callout>}
                {visiting && (
                  <Callout>
                    <span className="font-semibold">This week you&apos;re meeting with {cohortName(visiting)}</span>: {meetingTime(visiting)}
                    {visiting.location && `, at ${visiting.location}`}.
                  </Callout>
                )}
                <Goals week={w} />
                <MemoBox text={memo.text} author={memo.author} />
                <Readings key={key} readings={rs} logs={logs} editable />
                {w.nextWeek.trim() && <NextWeek text={w.nextWeek} />}
              </>
            );
            return other ? (
              <TrackSwitch
                key={week}
                views={[
                  { label: other.ownLabel, heading: <WeekHeading week={weekInfo} />, content: page(weekInfo, readings, `${week}`, false) },
                  {
                    label: other.label,
                    warning: other.warning,
                    heading: <WeekHeading week={other.week} />,
                    content: page(other.week, other.readings, `${week}:other`, false),
                  },
                ]}
              />
            ) : (
              page(weekInfo, readings, `${week}`)
            );
          })()
        ) : (
          <FacilitatorWeek
            week={weekInfo}
            readings={readings}
            other={other}
            logs={logs}
            personalGuide={note.guide}
            memo={memo.text}
            // Previews show the page without anything to edit.
            editable={!isAdmin && !viewer.preview}
            readOnly={!!viewer.preview}
            cohort={cohort}
            members={members}
            fellows={roster.fellows}
            cohorts={roster.cohorts}
            visits={visits}
            requests={isFellow ? [] : await getRequests()}
            tab={tab}
            pins={pins}
            link={(t, p) => href(week, t, cohort?.id, p)}
          />
        )}
      </PortalLayout>
      {announcements.length > 0 && (
        <div className="fixed bottom-5 left-5 z-40 flex w-[min(420px,calc(100vw-40px))] flex-col gap-3 max-sm:inset-x-3 max-sm:bottom-3 max-sm:w-auto print:hidden">
          {announcements.map((a) => (
            <Announcement key={a.text} text={a.text} url={a.url} />
          ))}
        </div>
      )}
    </>
  );
}

// Week 1's core readings (or all of them, if none are marked core) that the
// fellow has marked done, for the "Get started" checklist.
function week1Progress(readings: Reading[], logs: ReadingLog[]) {
  const week1 = readings.filter((r) => r.week === 1 && !readings.some((p) => p.partOf === r.id));
  const core = week1.some((r) => r.section === "Core") ? week1.filter((r) => r.section === "Core") : week1;
  const done = new Set(logs.filter((l) => l.done).map((l) => l.readingId));
  return { ids: core.map((r) => r.id), done: core.filter((r) => done.has(r.id)).map((r) => r.id) };
}

// "Leo's cohort", or the cohort's own name if it has no facilitator yet.
const cohortName = (c: Cohort) => (c.facilitatorNames.length ? `${c.facilitatorNames.map((n) => n.split(" ")[0]).join(" and ")}'s cohort` : c.label);

// "18:00" as "6 pm", "17:30" as "5:30 pm".
function clock(hhmm: string) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) return hhmm;
  const h = Number(m[1]);
  return `${h % 12 || 12}${m[2] === "00" ? "" : `:${m[2]}`} ${h < 12 ? "am" : "pm"}`;
}
const meetingTime = (c: Cohort) =>
  [c.meeting.day && `${c.meeting.day}s`, c.meeting.start && c.meeting.end && `${clock(c.meeting.start)} to ${clock(c.meeting.end)}`].filter(Boolean).join(", ");

// What's different about a cohort's session in a week, once an admin has
// settled it: a substitute, or a new date or time. Null if nothing is.
function scheduleNote(c: Cohort | null | undefined, week: number) {
  const s = c ? sessionOf(c, week) : undefined;
  if (!c || !s || (!s.sub && !s.moved)) return null;
  const usual = c.facilitatorNames.map((n) => n.split(" ")[0]).join(" and ");
  const parts = [
    s.moved && `This week's session is on ${shortDate(s.date)}, ${clock(s.start)} to ${clock(s.end)}${s.usualDate !== s.date ? ` (instead of ${shortDate(s.usualDate)})` : ""}.`,
    s.sub && `${s.moved ? "It's" : "This week's session is"} led by ${s.sub}${usual ? `, filling in for ${usual}` : ""}.`,
  ];
  return parts.filter(Boolean).join(" ");
}

// A highlighted note above a week's page.
function Callout({ children }: { children: React.ReactNode }) {
  return <div className="mb-5 rounded-[14px] border border-accent/30 bg-accent/[0.06] px-5 py-3.5 text-[14.5px] leading-relaxed">{children}</div>;
}

function DocIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 20 20" className="shrink-0" aria-hidden>
      <path d="M5 2h7l4 4v12H5z M12 2v4h4 M8 10h6 M8 13h6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

function WeekHeading({ week, note }: { week: Week; note?: string }) {
  return (
    <header className="mb-5">
      <p className="text-[12px] font-semibold tracking-[0.14em] text-muted uppercase">Week {week.number}</p>
      {week.title && <h1 className="mt-0.5 text-[21px] leading-snug font-semibold">{week.title}</h1>}
      {note && <p className="mt-2 text-[14px] text-muted">{note}</p>}
    </header>
  );
}

// The week's framing, just under the week's title.
function Goals({ week }: { week: Week }) {
  if (!week.goals.trim()) return null;
  return (
    <div className="mb-6 px-1 text-text">
      <Markdown>{week.goals}</Markdown>
    </div>
  );
}

async function FacilitatorWeek({
  week,
  readings,
  other,
  logs,
  personalGuide,
  memo,
  editable,
  readOnly,
  cohort,
  members,
  fellows,
  cohorts,
  visits,
  requests,
  tab,
  pins,
  link,
}: {
  week: Week & { draft: boolean };
  readings: Reading[];
  other: { ownLabel: string; label: string; warning: string; week: Week; readings: Reading[] } | null;
  logs: ReadingLog[];
  personalGuide: string;
  memo: string;
  editable: boolean;
  // A preview: attendance and requests are shown but can't be changed.
  readOnly: boolean;
  cohort: Cohort | null;
  members: Fellow[];
  fellows: Fellow[];
  cohorts: Cohort[];
  visits: Visit[];
  requests: SessionRequest[];
  tab: string;
  pins: string[];
  link: (tab: string, pins: string[]) => string;
}) {
  // Fellows from elsewhere at this cohort's session this week, and this
  // cohort's own fellows who are at another cohort's.
  const thisWeek = visits.filter((v) => v.week === week.number);
  // Fellows of this cohort who said they can't make this week's session, or
  // asked to switch out of it. The reason shows only if they chose to tell
  // their facilitator.
  const notices = cohort
    ? requests
        .filter((r) => r.fromId === cohort.id && r.week === week.number && (r.kind === "Can't make it" ? r.status !== "Withdrawn" : isOpen(r)))
        .flatMap((r) => {
          const f = members.find((m) => m.id === r.fellowId);
          if (!f) return [];
          const to = cohorts.find((c) => c.id === r.toId);
          const note =
            r.kind === "Can't make it"
              ? `can't make it${r.status === "Approved" && to ? `, joining ${cohortName(to)}` : ""}`
              : `requested a switch to ${to ? cohortName(to) : "another cohort"}, waiting for an admin`;
          return [{ id: f.id, name: f.name, note, reason: r.tellFacilitator ? r.reason : "" }];
        })
    : [];
  const noteFor = (id: string) => {
    const n = notices.find((x) => x.id === id);
    return n ? (n.reason ? `${n.note}: "${n.reason}"` : n.note) : "";
  };
  const cantMake = notices.filter((n) => n.note.startsWith("can't"));
  const switching = notices.filter((n) => !n.note.startsWith("can't"));
  const joining = cohort
    ? thisWeek.filter((v) => v.cohortId === cohort.id).flatMap((v) => {
        const f = fellows.find((x) => x.id === v.fellowId);
        return f ? [{ ...v, name: f.name, home: f.cohortIds.map((id) => cohorts.find((c) => c.id === id)).find(Boolean) }] : [];
      })
    : [];
  const away = members.flatMap((m) => {
    const v = thisWeek.find((x) => x.fellowId === m.id && x.cohortId !== cohort?.id);
    const host = v && cohorts.find((c) => c.id === v.cohortId);
    return host ? [{ id: m.id, name: m.name, host }] : [];
  });
  const tabs = [
    ["guide", "Facilitator guide"],
    ["readings", "Readings"],
    ["attendance", "Take attendance"],
    ["people", "People"],
    ["feedback", "Feedback"],
  ];
  const cohortLabel = (f: Fellow) => f.cohortIds.map((id) => cohorts.find((c) => c.id === id)?.label).filter(Boolean).join(", ");

  async function panel(name: string): Promise<React.ReactNode> {
    if (name === "guide") {
      return <FacilitatorGuide key={week.number} week={week.number} original={week.guide} personal={personalGuide} editable={editable} />;
    }
    if (name === "readings") {
      const section = (w: Week, rs: Reading[], key: string) => (
        <section>
          {w.nextWeek.trim() && <NextWeekLink />}
          {w !== week && w.title && <h2 className="mb-3 text-[18px] font-semibold">{w.title}</h2>}
          <Goals week={w} />
          {cohort && editable ? (
            <MemoEditor key={`${cohort.id}:${week.number}`} cohortId={cohort.id} week={week.number} initial={memo} />
          ) : (
            <MemoBox text={memo} author="" />
          )}
          <Readings key={key} readings={rs} logs={logs} editable={editable} />
          {w.nextWeek.trim() && <NextWeek text={w.nextWeek} />}
        </section>
      );
      return other ? (
        <TrackSwitch
          key={week.number}
          views={[
            { label: other.ownLabel, content: section(week, readings, `${week.number}`) },
            { label: other.label, warning: other.warning, content: section(other.week, other.readings, `${week.number}:other`) },
          ]}
        />
      ) : (
        section(week, readings, `${week.number}`)
      );
    }
    if (!cohort) return <p className="text-[15px] text-muted">You aren&apos;t linked to a cohort in Airtable yet.</p>;
    if (name === "people") {
      const backgrounds = await getBackgrounds();
      // This cohort's fellows (marked if they're at another cohort in the week
      // open in the sidebar), then that week's visitors, then anyone who left.
      // "Leo's cohort", or the cohort's full name when its facilitator runs more
      // than one, so "Annie's cohort" can't mean either of two.
      const which = (c: Cohort) => (cohorts.some((o) => o.id !== c.id && cohortName(o) === cohortName(c)) ? c.label : cohortName(c));
      const own = members.map((m) => {
        const host = away.find((a) => a.id === m.id)?.host;
        return { id: m.id, name: m.name, left: m.status, away: host ? which(host) : "", background: backgrounds.get(m.id) };
      });
      const visitors = joining.map((j) => ({ id: j.fellowId, name: j.name, visiting: j.home ? which(j.home) : "another cohort", background: backgrounds.get(j.fellowId) }));
      return <CohortPeople week={week.number} people={[...own.filter((p) => !p.left), ...visitors, ...own.filter((p) => p.left)]} />;
    }
    if (name === "feedback") return <FacilitatorFeedback rows={await getFacilitatorFeedback(cohort.id)} />;
    // Requests to leave or join this cohort, for any week still to come.
    const mine = requests.filter((r) => (r.fromId === cohort.id || r.toId === cohort.id) && recent(r, torontoToday()));
    // Fellows who sent this week's feedback with their name: their answers.
    const named = await getNamedFeedback();
    const requestList = mine.length > 0 && (
      <section className="mb-8">
        <h3 className="mb-2 text-[15px] font-semibold">Requests to miss or switch a session</h3>
        <RequestList
          capacity={CAPACITY}
          empty=""
          rows={describe(mine, { fellows, cohorts, visits, requests }, (r) => r.tellFacilitator)}
        />
      </section>
    );
    if (!ATTENDANCE_FIELDS[week.number])
      return (
        <>
          {requestList}
          <p className="text-[15px] text-muted">Week {week.number} has no session, so there&apos;s no attendance to take.</p>
        </>
      );
    return (
      <fieldset disabled={readOnly} className="contents">
      {requestList}
      <Attendance
        key={`${cohort.id}:${week.number}`}
        cohortId={cohort.id}
        week={week.number}
        members={members.map((m) => ({
          id: m.id,
          name: m.name,
          status: m.attendance[week.number] ?? "",
          feedback: m.feedbackWeeks.includes(week.number),
          answers: named.get(`${m.name.trim().toLowerCase()}|${week.number}`) ?? null,
          left: m.status,
          away: away.find((a) => a.id === m.id)?.host.label ?? "",
          note: noteFor(m.id),
        }))}
        visitors={joining.map((v) => ({ id: v.fellowId, name: v.name, home: v.home?.label ?? "", planned: v.planned }))}
        candidates={fellows
          .filter((f) => !f.cohortIds.includes(cohort.id) && !f.status)
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((f) => ({ id: f.id, name: f.name, home: cohortLabel(f) }))}
      />
      </fieldset>
    );
  }

  // A pinned tab opens with every pinned tab beside it, as tiles; any other
  // tab opens on its own.
  const shown = pins.includes(tab) ? pins : [tab];
  const weekless = shown.every((name) => name === "people" || name === "feedback");
  const labelOf = (name: string) => tabs.find(([key]) => key === name)?.[1] ?? name;
  const nodes = Object.fromEntries(await Promise.all(shown.map(async (name) => [name, await panel(name)] as const)));

  return (
    <>
      {/* People and Feedback are the same whatever week is open. */}
      {!weekless && <WeekHeading week={week} note={week.draft ? "Not published yet, so fellows can't see this week. This is the draft." : undefined} />}
      {!weekless && week.number === 6 && (
        <Callout>
          <span className="font-semibold">Leave 15 minutes at the end of this session for fellows to fill out the end of fellowship feedback form.</span> They open it from their
          week 6 page or the button in their top bar.
        </Callout>
      )}
      {!weekless && (joining.length > 0 || away.length > 0 || notices.length > 0 || !!scheduleNote(cohort, week.number)) && (
        <Callout>
          {scheduleNote(cohort, week.number) && <p className="font-semibold">{scheduleNote(cohort, week.number)}</p>}
          {joining.length > 0 && (
            <p>
              <span className="font-semibold">Joining this week:</span>{" "}
              {joining.map((j) => (j.home ? `${j.name} (from ${cohortName(j.home)})` : j.name)).join(", ")}
            </p>
          )}
          {away.length > 0 && (
            <p>
              <span className="font-semibold">At another cohort this week:</span> {away.map((a) => `${a.name} (with ${cohortName(a.host)})`).join(", ")}
            </p>
          )}
          {cantMake.filter((n) => !away.some((a) => a.id === n.id)).length > 0 && (
            <p>
              <span className="font-semibold">Can&apos;t make it this week:</span>{" "}
              {cantMake
                .filter((n) => !away.some((a) => a.id === n.id))
                .map((n) => (n.reason ? `${n.name} ("${n.reason}")` : n.name))
                .join(", ")}
            </p>
          )}
          {switching.length > 0 && (
            <p>
              <span className="font-semibold">Requested a switch out this week:</span> {switching.map((n) => `${n.name} (${n.note.replace(", waiting for an admin", "")})`).join(", ")}
            </p>
          )}
        </Callout>
      )}
      <nav className="mb-5 flex flex-wrap gap-1" aria-label="Week sections">
        {tabs.map(([key, label]) => {
          const pinned = pins.includes(key);
          const open = tab === key;
          const beside = !open && shown.includes(key);
          return (
            <span
              key={key}
              className={`flex items-center rounded-[10px] ${open ? "bg-accent text-white" : beside ? "bg-accent/10 text-accent" : "text-text-secondary"}`}
            >
              <Link
                href={link(key, pins)}
                scroll={false}
                aria-current={open ? "page" : undefined}
                className={`py-1.5 pl-3 text-[14px] font-semibold ${open ? "" : "hover:text-accent"}`}
              >
                {label}
              </Link>
              {/* Pins or unpins the tab. Pinning opens the pinned tabs together. */}
              <Link
                href={pinned ? link(tab, pins.filter((p) => p !== key)) : link(key, [...pins, key])}
                scroll={false}
                aria-label={pinned ? `Unpin ${label}` : `Pin ${label}`}
                title={pinned ? "Unpin" : "Pin, to open it beside the other pinned tabs"}
                className={`flex h-8 items-center pr-2.5 pl-1.5 ${pinned ? "" : "opacity-35 hover:opacity-100"}`}
              >
                <PinIcon filled={pinned} />
              </Link>
            </span>
          );
        })}
      </nav>
      <PanelGrid
        panels={shown.map((name) => {
          const pinned = pins.includes(name);
          return { name, label: labelOf(name), pinned, pinHref: link(tab, pinned ? pins.filter((p) => p !== name) : [...pins, name]) };
        })}
      >
        {nodes}
      </PanelGrid>
    </>
  );
}
