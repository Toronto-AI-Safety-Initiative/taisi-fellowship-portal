import Link from "next/link";
import { redirect } from "next/navigation";
import AdminCohorts from "@/components/admin/Cohorts";
import AdminContent from "@/components/admin/Content";
import AdminFeedback from "@/components/admin/Feedback";
import AdminLinks from "@/components/admin/Links";
import TopBar from "@/components/TopBar";
import AdminInbox from "@/components/admin/Inbox";
import People from "@/components/admin/People";
import Planner from "@/components/admin/Planner";
import { fromSlots, parseTimetable } from "@/lib/availability";
import { planFromDraft, planFromRoster } from "@/lib/plan";
import { getAccounts, getContent, getFeedback, getPeopleActivity, getPlannerData, getReminders, getSignupRequests, getRoster, getSettings, getViewer, getVisits, liveContent, type Cohort, type Fellow } from "@/lib/data";
import { ATTENDANCE_FIELDS, SETTINGS, type AttendanceStatus } from "@/lib/schema";

export const metadata = { title: "Admin | TAISI Fellowship Portal" };

const TABS = [
  ["cohorts", "Cohorts"],
  ["plan", "Make cohorts"],
  ["people", "People"],
  ["attendance", "Attendance"],
  ["feedback", "Feedback"],
  ["content", "Readings and guides"],
  ["inbox", "Inbox"],
  ["links", "Links"],
] as const;

export default async function Admin({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  if (viewer.account.role !== "admin") redirect("/");
  const requested = (await searchParams).tab;
  const tab = TABS.some(([key]) => key === requested) ? requested! : "cohorts";
  const roster = await getRoster();
  const unassigned = roster.fellows.filter((f) => !f.cohortIds.length).length;

  let body: React.ReactNode;
  if (tab === "cohorts") {
    body = (
      <AdminCohorts
        cohorts={roster.cohorts}
        facilitators={roster.facilitators.map((f) => ({ id: f.id, name: f.name }))}
        fellows={[...roster.fellows]
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((f) => ({ id: f.id, name: f.name, email: f.email, timetable: f.timetable, cohortId: f.cohortIds[0] ?? "" }))}
      />
    );
  } else if (tab === "people") {
    const [requests, activity, content] = await Promise.all([getSignupRequests(), getPeopleActivity(), getContent()]);
    const cohortOf = (ids: string[]) => ids.map((id) => roster.cohorts.find((c) => c.id === id)?.label).filter(Boolean).join(", ");
    // Week 1's core readings (all of them if none are core), as fellows see them.
    const week1 = liveContent(content, false).readings.filter((r, _, all) => r.week === 1 && !all.some((p) => p.partOf === r.id));
    const core = week1.some((r) => r.section === "Core") ? week1.filter((r) => r.section === "Core") : week1;
    body = (
      <People
        requests={requests}
        candidates={[...roster.fellows, ...roster.facilitators]
          .filter((p) => !activity.accounts.has(p.id))
          .map((p) => ({ id: p.id, role: p.role as "fellow" | "facilitator", name: p.name, detail: cohortOf(p.cohortIds) || p.emails[0] || "" }))}
        fellows={[...roster.fellows]
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((f) => {
            const account = activity.accounts.get(f.id);
            const read = activity.read.get(f.id);
            const current = roster.cohorts.find((c) => c.id === f.cohortIds[0])?.currentWeek ?? 0;
            return {
              id: f.id,
              name: f.name,
              cohort: cohortOf(f.cohortIds),
              account: account?.email ?? "",
              lastSignIn: account?.lastSignIn ?? "",
              survey0: f.survey0Done,
              discord: !!f.discord,
              week1: { done: core.filter((r) => read?.has(r.id)).length, total: core.length },
              // Sessions already held: the weeks before the cohort's current one.
              feedbackMissing: Object.keys(ATTENDANCE_FIELDS)
                .map(Number)
                .filter((w) => w < current && !f.feedbackWeeks.includes(w)),
            };
          })}
        facilitators={roster.facilitators.map((f) => {
          const account = activity.accounts.get(f.id);
          return { id: f.id, name: f.name, cohort: cohortOf(f.cohortIds), account: account?.email ?? "", lastSignIn: account?.lastSignIn ?? "" };
        })}
      />
    );
  } else if (tab === "attendance") {
    body = <AttendanceGrid cohorts={roster.cohorts} fellows={roster.fellows} visits={await getVisits()} />;
  } else if (tab === "feedback") {
    const [feedback, content] = await Promise.all([getFeedback(), getContent()]);
    body = (
      <AdminFeedback
        {...feedback}
        cohorts={roster.cohorts.map((c) => ({ id: c.id, name: c.label }))}
        readings={[...new Map([...liveContent(content, true).readings, ...content.readings].map((r) => [r.id, { id: r.id, title: r.title, week: r.week }])).values()]}
      />
    );
  } else if (tab === "content") {
    const content = await getContent();
    body = <AdminContent weeks={content.weeks} readings={content.readings} />;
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
    const plannerFellows = roster.fellows
      .map((f) => ({ id: f.id, name: f.name, timetable: f.timetable, availability: parseTimetable(f.timetable), ...(planner.profiles.get(f.id) ?? { major: "", year: "", track: "" }) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    body = (
      <Planner
        fellows={plannerFellows}
        facilitators={planner.facilitators.map((f) => ({ id: f.id, name: f.name, preferences: f.preferences, comments: f.comments, availability: fromSlots(f.slots) }))}
        storedNumbers={Object.fromEntries(roster.cohorts.map((c) => [c.id, c.groupName]))}
        initial={planFromDraft(planner.draft, roster)}
        airtable={planFromRoster(roster)}
      />
    );
  } else {
    const settings = await getSettings();
    body = <AdminLinks settings={SETTINGS.map((s) => ({ name: s.name, help: s.help, url: settings[s.name] }))} />;
  }

  return (
    <>
      <TopBar
        title="Admin"
        subtitle={`${roster.fellows.length} fellows · ${roster.cohorts.length} cohorts${unassigned ? ` · ${unassigned} not in a cohort` : ""}`}
      >
        <span className="hidden px-2 text-[13px] text-muted xl:inline">{viewer.account.email}</span>
        <a href="/preview/fellow" className="btn btn-secondary px-3 py-1.5 text-[13px]">
          Preview fellow
        </a>
        <a href="/preview/facilitator" className="btn btn-secondary px-3 py-1.5 text-[13px]">
          Preview facilitator
        </a>
      </TopBar>
      <nav aria-label="Admin sections">
        <div className="mx-auto flex max-w-[1200px] gap-1 overflow-x-auto px-4 pt-5 sm:px-6">
          {TABS.map(([key, label]) => (
            <Link
              key={key}
              href={`/admin?tab=${key}`}
              scroll={false}
              aria-current={tab === key ? "page" : undefined}
              className={`shrink-0 rounded-[10px] px-3 py-1.5 text-[14px] font-semibold ${tab === key ? "bg-accent text-white" : "text-text-secondary hover:text-accent"}`}
            >
              {label}
            </Link>
          ))}
        </div>
      </nav>
      <main className="mx-auto max-w-[1200px] px-4 pt-6 pb-28 sm:px-6">{body}</main>
    </>
  );
}

const MARK: Record<AttendanceStatus, { short: string; style: string }> = {
  "Fully present": { short: "P", style: "bg-accent text-white" },
  "Left early": { short: "L", style: "bg-amber-mist text-plum-deep" },
  "Absent with warning": { short: "A", style: "bg-black/[0.08] text-text" },
  "Absent without warning": { short: "X", style: "bg-danger text-white" },
  "Attended different cohort": { short: "V", style: "border border-accent text-accent" },
};

function AttendanceGrid({ cohorts, fellows, visits }: { cohorts: Cohort[]; fellows: Fellow[]; visits: Awaited<ReturnType<typeof getVisits>> }) {
  const weeks = Object.keys(ATTENDANCE_FIELDS).map(Number);
  const groups = [
    ...cohorts.map((c) => ({ id: c.id, label: c.label, members: fellows.filter((f) => f.cohortIds.includes(c.id)) })),
    { id: "", label: "Not in a cohort", members: fellows.filter((f) => !f.cohortIds.length) },
  ].filter((g) => g.members.length);
  const cohortLabel = (id: string) => cohorts.find((c) => c.id === id)?.label ?? "another cohort";

  return (
    <div>
      <p className="flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-text-secondary">
        {Object.entries(MARK).map(([status, m]) => (
          <span key={status} className="flex items-center gap-1.5">
            <span className={`inline-flex h-5 w-5 items-center justify-center text-[11px] font-semibold ${m.style}`}>{m.short}</span>
            {status}
          </span>
        ))}
      </p>
      {groups.length === 0 && <p className="mt-6 text-[15px] text-muted">No fellows yet.</p>}
      {groups.map((g) => (
        <section key={g.id || "none"} className="mt-8">
          <h2 className="text-[18px] font-semibold">{g.label}</h2>
          <div className="card mt-2 overflow-x-auto px-4">
            <table className="w-full min-w-[560px] border-collapse text-[14px]">
              <thead>
                <tr className="border-b border-line text-left text-[12px] font-semibold tracking-[0.08em] text-muted uppercase">
                  <th className="py-2 pr-4 font-semibold">Fellow</th>
                  {weeks.map((w) => (
                    <th key={w} className="w-12 py-2 text-center font-semibold">
                      W{w}
                    </th>
                  ))}
                  <th className="w-24 py-2 text-right font-semibold">Attended</th>
                </tr>
              </thead>
              <tbody>
                {[...g.members]
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((f) => {
                    const marked = weeks.filter((w) => f.attendance[w]);
                    const came = marked.filter((w) => f.attendance[w] !== "Absent with warning" && f.attendance[w] !== "Absent without warning");
                    return (
                      <tr key={f.id} className="border-b border-line last:border-b-0">
                        <td className="py-2 pr-4 font-medium">{f.name}</td>
                        {weeks.map((w) => {
                          const status = f.attendance[w];
                          const visit = status === "Attended different cohort" ? visits.find((v) => v.fellowId === f.id && v.week === w) : undefined;
                          return (
                            <td key={w} className="py-2 text-center">
                              {status ? (
                                <span
                                  title={visit ? `Went to ${cohortLabel(visit.cohortId)}` : status}
                                  className={`inline-flex h-6 w-6 items-center justify-center text-[12px] font-semibold ${MARK[status].style}`}
                                >
                                  {MARK[status].short}
                                </span>
                              ) : (
                                <span className="text-muted/50" aria-label="Not marked">
                                  ·
                                </span>
                              )}
                            </td>
                          );
                        })}
                        <td className="py-2 text-right tabular-nums text-text-secondary">{marked.length ? `${came.length} of ${marked.length}` : ""}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
