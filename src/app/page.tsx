import Link from "next/link";
import { redirect } from "next/navigation";
import Attendance from "@/components/Attendance";
import CohortPeople from "@/components/CohortPeople";
import FeedbackButtons from "@/components/FeedbackForms";
import FacilitatorGuide, { PinLink } from "@/components/FacilitatorGuide";
import Inbox from "@/components/Inbox";
import Markdown from "@/components/Markdown";
import { MemoBox, MemoEditor } from "@/components/Memo";
import NextMeeting from "@/components/NextMeeting";
import { NextWeek, NextWeekLink } from "@/components/NextWeek";
import NotesPanel from "@/components/NotesPanel";
import Onboarding, { Todo } from "@/components/Onboarding";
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
  getViewer,
  getVisits,
  forTrack,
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
import { opensOn, sessionWeek, shortDate, torontoToday } from "@/lib/schedule";
import { ATTENDANCE_FIELDS, CONFIRM, WEEK_NUMBERS } from "@/lib/schema";

type Params = { week?: string; cohort?: string; tab?: string; pin?: string };

// Opens on the cohort's current week unless another week is picked.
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
  const [content, roster, settings, inbox, visits, confirmation] = await Promise.all([
    getContent(),
    getRoster(),
    getSettings(),
    getInbox(viewer),
    getVisits(),
    // Previews stand in for a fellow, so there's nothing of theirs to find.
    isFellow && !viewer.preview ? confirmationFor(viewer.person as Fellow, viewer.account.email) : null,
  ]);

  // Everyone sees each week as last published. Facilitators also see weeks
  // not yet published, from the draft, so they can prepare.
  const live = liveContent(content, !isFellow);
  const cohort = isFellow
    ? viewer.cohorts[0] ?? null
    : viewer.cohorts.find((c) => c.id === params.cohort) ?? viewer.cohorts[0] ?? null;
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
    const dates = [opensOn(cohort.meeting.first, n), hostFor(n) ? opensOn(hostFor(n)!.meeting.first, n) : null];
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
  const readings = live.readings.filter((r) => r.week === week && forTrack(r, cohort?.track ?? ""));
  let members = cohort
    ? roster.fellows.filter((f) => f.cohortIds.includes(cohort.id) && !f.status).sort((a, b) => a.name.localeCompare(b.name))
    : [];
  // The local facilitator demo fills an empty cohort with stand-in names so
  // the attendance screen can be tried.
  if (!isFellow && viewer.account.id === "demo" && !members.length) members = DEMO_FELLOWS;

  // Facilitators can pin the guide or the readings, which then stays beside
  // whichever tab they open.
  const tab = ["guide", "attendance", "readings", "people", "feedback"].includes(params.tab ?? "") ? params.tab! : "guide";
  const pin = params.pin === "guide" || params.pin === "readings" ? params.pin : "";
  const href = (w: number, t = tab, c = cohort?.id, p = pin) =>
    isFellow ? `/?week=${w}` : `/?${new URLSearchParams({ ...(c && { cohort: c }), week: String(w), tab: t, ...(p && { pin: p }) })}`;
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
  const lastSession = cohort ? sessionWeek(cohort.meeting.first, today) : null;
  const sessionNow = lastSession !== null ? sessionWeek((hostFor(lastSession) ?? cohort!).meeting.first, today) : null;
  const feedbackWeek =
    sessionNow !== null && sessionWeeks.includes(sessionNow)
      ? sessionNow
      : current !== null && sessionWeeks.includes(current)
        ? current
        : sessionWeeks.includes(week)
          ? week
          : 1;
  const sent = isFellow
    ? (viewer.person as Fellow).feedbackWeeks.includes(feedbackWeek)
    : cohort && !isAdmin
      ? (await getReportWeeks(cohort.id, viewer.person.name)).includes(feedbackWeek)
      : false;
  const doc = cohort?.sessionDoc || settings["Shared doc"];

  const memo = cohort ? await getMemo(cohort.id, week) : { text: "", author: "" };
  const [logs, note] = isAdmin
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
            ? `Preview as a ${isFellow ? "fellow" : "facilitator"}. Nothing here is saved.`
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
            meeting={meetingWith.meeting}
            location={meetingWith.location}
            address={meetingWith.address}
            oneTime={visitingNow ? cohortName(visitingNow) : ""}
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
        {!isFellow && !isAdmin && (
          <Link href="/handbook" className="px-2 py-1.5 text-[13px] font-semibold text-text-secondary hover:text-accent">
            Handbook
          </Link>
        )}
        {doc ? (
          <a href={doc} target="_blank" rel="noopener noreferrer" className="btn btn-secondary px-3 py-1.5 text-[13px]">
            <DocIcon />
            {cohort?.sessionDoc ? "Cohort doc" : "Shared doc"}
          </a>
        ) : (
          <span
            className="btn btn-secondary cursor-default border-line px-3 py-1.5 text-[13px] text-muted"
            title={isAdmin ? "Add a doc on the admin Cohorts tab" : "No cohort doc yet"}
          >
            <DocIcon />
            Cohort doc
          </span>
        )}
        {!isAdmin && (
          <FeedbackButtons
            role={isFellow ? "fellow" : "facilitator"}
            cohortId={cohort?.id ?? null}
            cohorts={isFellow ? [] : viewer.cohorts.map((c) => ({ id: c.id, label: c.label }))}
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
        {/* From week 2 on, the one thing to do is the session feedback. */}
        {isFellow && week >= 2 && ATTENDANCE_FIELDS[week] && weekInfo && (
          <section className="card mb-5 px-5 py-4">
            <ul>
              <Todo done={(viewer.person as Fellow).feedbackWeeks.includes(week)} title="Fill out the session feedback at the end of your session" />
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
          />
        )}
        {!weekInfo ? (
          <p className="text-[15px] text-muted">Nothing has been posted yet. Check back soon.</p>
        ) : isFellow ? (
          <>
            <WeekHeading week={weekInfo} />
            {weekInfo.nextWeek.trim() && <NextWeekLink />}
            {visiting && (
              <Callout>
                <span className="font-semibold">This week you&apos;re meeting with {cohortName(visiting)}</span>: {meetingTime(visiting)}
                {visiting.location && `, at ${visiting.location}`}.
              </Callout>
            )}
            <Goals week={weekInfo} />
            <MemoBox text={memo.text} author={memo.author} />
            <Readings key={week} readings={readings} logs={logs} editable />
            {weekInfo.nextWeek.trim() && <NextWeek text={weekInfo.nextWeek} />}
          </>
        ) : (
          <FacilitatorWeek
            week={weekInfo}
            readings={readings}
            logs={logs}
            personalGuide={note.guide}
            memo={memo.text}
            editable={!isAdmin}
            cohort={cohort}
            members={members}
            fellows={roster.fellows}
            cohorts={roster.cohorts}
            visits={visits}
            tab={tab}
            pin={pin}
            link={(t, p) => href(week, t, cohort?.id, p)}
          />
        )}
      </PortalLayout>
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
  logs,
  personalGuide,
  memo,
  editable,
  cohort,
  members,
  fellows,
  cohorts,
  visits,
  tab,
  pin,
  link,
}: {
  week: Week & { draft: boolean };
  readings: Reading[];
  logs: ReadingLog[];
  personalGuide: string;
  memo: string;
  editable: boolean;
  cohort: Cohort | null;
  members: Fellow[];
  fellows: Fellow[];
  cohorts: Cohort[];
  visits: Visit[];
  tab: string;
  pin: string;
  link: (tab: string, pin: string) => string;
}) {
  // Fellows from elsewhere at this cohort's session this week, and this
  // cohort's own fellows who are at another cohort's.
  const thisWeek = visits.filter((v) => v.week === week.number);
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
    ["attendance", "Attendance"],
    ["people", "People"],
    ["feedback", "Feedback"],
  ];
  // The pin control on a panel: pins it, or unpins it if it's the pinned one.
  const pinFor = (panel: string) => ({ href: link(tab, pin === panel ? "" : panel), pinned: pin === panel });
  const cohortLabel = (f: Fellow) => f.cohortIds.map((id) => cohorts.find((c) => c.id === id)?.label).filter(Boolean).join(", ");

  async function panel(name: string): Promise<React.ReactNode> {
    if (name === "guide") {
      return <FacilitatorGuide key={week.number} week={week.number} original={week.guide} personal={personalGuide} editable={editable} pin={pinFor("guide")} />;
    }
    if (name === "readings") {
      return (
        <section>
          <div className="mb-2 flex justify-end px-1 text-[13px] font-semibold">
            <PinLink {...pinFor("readings")} />
          </div>
          {week.nextWeek.trim() && <NextWeekLink />}
          <Goals week={week} />
          {cohort && editable ? (
            <MemoEditor key={`${cohort.id}:${week.number}`} cohortId={cohort.id} week={week.number} initial={memo} />
          ) : (
            <MemoBox text={memo} author="" />
          )}
          <Readings key={week.number} readings={readings} logs={logs} editable={editable} />
          {week.nextWeek.trim() && <NextWeek text={week.nextWeek} />}
        </section>
      );
    }
    if (!cohort) return <p className="text-[15px] text-muted">You aren&apos;t linked to a cohort in Airtable yet.</p>;
    if (name === "people") {
      const backgrounds = await getBackgrounds();
      return <CohortPeople people={members.map((m) => ({ id: m.id, name: m.name, background: backgrounds.get(m.id) }))} />;
    }
    if (name === "feedback") {
      const rows = await getFacilitatorFeedback(cohort.id);
      if (!rows.length) return <p className="text-[15px] text-muted">No feedback from your cohort yet.</p>;
      return (
        <ul className="space-y-2.5">
          {rows.map((r) => (
            <li key={r.id} className="card px-5 py-4">
              <p className="text-[12px] font-semibold tracking-[0.1em] text-muted uppercase">{r.week}</p>
              {r.better && (
                <div className="mt-2">
                  <p className="text-[13px] font-semibold">What could your facilitator have done better?</p>
                  <p className="mt-0.5 text-[14.5px] leading-relaxed whitespace-pre-wrap">{r.better}</p>
                </div>
              )}
              {r.well && (
                <div className="mt-2">
                  <p className="text-[13px] font-semibold">Is there anything your facilitator did that worked really well?</p>
                  <p className="mt-0.5 text-[14.5px] leading-relaxed whitespace-pre-wrap">{r.well}</p>
                </div>
              )}
            </li>
          ))}
        </ul>
      );
    }
    if (!ATTENDANCE_FIELDS[week.number]) return <p className="text-[15px] text-muted">Week {week.number} has no session, so there&apos;s no attendance to take.</p>;
    return (
      <Attendance
        key={`${cohort.id}:${week.number}`}
        cohortId={cohort.id}
        week={week.number}
        members={members.map((m) => ({
          id: m.id,
          name: m.name,
          status: m.attendance[week.number] ?? "",
          away: away.find((a) => a.id === m.id)?.host.label ?? "",
        }))}
        visitors={joining.map((v) => ({ id: v.fellowId, name: v.name, home: v.home?.label ?? "", planned: v.planned }))}
        candidates={fellows
          .filter((f) => !f.cohortIds.includes(cohort.id))
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((f) => ({ id: f.id, name: f.name, home: cohortLabel(f) }))}
      />
    );
  }

  const beside = pin && pin !== tab;

  return (
    <>
      <WeekHeading week={week} note={week.draft ? "Not published yet, so fellows can't see this week. This is the draft." : undefined} />
      {(joining.length > 0 || away.length > 0) && (
        <Callout>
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
        </Callout>
      )}
      <nav className="mb-5 flex flex-wrap gap-1" aria-label="Week sections">
        {tabs.map(([key, label]) => (
          <Link
            key={key}
            href={link(key, pin)}
            scroll={false}
            aria-current={tab === key ? "page" : undefined}
            className={`rounded-[10px] px-3 py-1.5 text-[14px] font-semibold ${tab === key ? "bg-accent text-white" : "text-text-secondary hover:text-accent"}`}
          >
            {label}
            {pin === key && tab !== key && <span className="ml-1.5 text-[11px] font-normal opacity-70">pinned</span>}
          </Link>
        ))}
      </nav>
      {beside ? (
        <div className="grid gap-6 xl:grid-cols-2">
          <div className="min-w-0">{await panel(pin)}</div>
          <div className="min-w-0">{await panel(tab)}</div>
        </div>
      ) : (
        await panel(tab)
      )}
    </>
  );
}
