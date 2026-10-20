import Link from "next/link";
import Markdown from "@/components/Markdown";
import { NextWeek } from "@/components/NextWeek";
import Readings from "@/components/Readings";
import TaisiMark from "@/components/TaisiMark";
import WeekMenu from "@/components/WeekMenu";
import { forCohort, forTrack, getContent, liveContent, weekForTrack } from "@/lib/data";
import { CURRICULA } from "@/lib/schema";

// Both curricula, one track at a time: the public /curriculum (published
// weeks only), and the private /guides/<key>, which adds each week's
// facilitator guide (in a folder tab beside the readings) and the weeks not
// published yet, as facilitators see them. It opens on the technical track
// unless another is asked for (/governance links ask for it); the weeks run
// down the side, as in the portal, and the header stays put while the page
// scrolls. Everything is in the address (?track=, &week=, &view=guide) so any
// view can be shared, and the PDF buttons open a printable copy
// (<base>/print) of the week or the whole track.
export default async function CurriculumPage({
  base,
  track,
  week,
  view,
  guides = false,
}: {
  base: string;
  track?: string;
  week?: string;
  view?: string;
  guides?: boolean;
}) {
  // Opens on the technical track unless another is asked for.
  const curriculum = CURRICULA.find((c) => c.slug === track) ?? CURRICULA[0];
  const href = (q: Record<string, string>) => `${base}?${new URLSearchParams(q)}`;

  let body: React.ReactNode = null;
  let pdfWeek = "";
  {
    const live = liveContent(await getContent(), guides, curriculum.track);
    const weeks = live.weeks.map((w) => weekForTrack(w, curriculum.track));
    // Weeks with no readings for this track are greyed out and can't be opened.
    const readingsOf = (n: number) => live.readings.filter((r) => r.week === n && forTrack(r, curriculum.track) && forCohort(r, ""));
    const filled = weeks.filter((x) => readingsOf(x.number).length > 0);
    const w = filled.find((x) => String(x.number) === week) ?? filled[0];
    pdfWeek = w ? String(w.number) : "";

    const showGuide = guides && view === "guide" && !!w?.guide.trim();
    const weekHref = (n: number, v?: string) => href({ track: curriculum.slug, week: String(n), ...(v && { view: v }) });

    body = !w ? (
      <p className="mt-8 text-[15px] text-muted">Nothing has been published yet.</p>
    ) : (
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[180px_minmax(0,1fr)] lg:gap-7">
        <aside className="min-w-0">
          <WeekMenu
            weeks={weeks.map((x) => {
              const empty = !readingsOf(x.number).length;
              return { number: x.number, title: x.title, available: !empty, empty, href: weekHref(x.number, showGuide && x.guide.trim() ? "guide" : undefined) };
            })}
            selected={w.number}
            current={null}
            resetScroll
          />
        </aside>
        <article className="min-w-0">
          <p className="text-[12px] font-semibold tracking-[0.14em] text-muted uppercase">Week {w.number}</p>
          <h1 className="mt-0.5 text-[21px] leading-snug font-semibold">
            {w.title}
            {w.draft && <span className="ml-2 rounded-full bg-black/[0.06] px-2 py-0.5 align-middle text-[12px] font-semibold text-text-secondary">Not published yet</span>}
          </h1>
          {guides && (
            <div role="tablist" aria-label="Week" className="mt-5 flex gap-1 px-2">
              {(
                [
                  ["", "Readings"],
                  ["guide", "Facilitator guide"],
                ] as const
              ).map(([v, label]) => {
                const on = (v === "guide") === showGuide;
                // A week without a guide has its tab greyed out.
                if (v === "guide" && !w.guide.trim())
                  return (
                    <span key={label} role="tab" aria-disabled className="rounded-t-xl border border-transparent bg-black/[0.03] px-4 py-2 text-[14px] font-semibold text-muted/60" title="No guide for this week yet">
                      {label}
                    </span>
                  );
                return (
                  <Link
                    key={label}
                    role="tab"
                    aria-selected={on}
                    href={weekHref(w.number, v || undefined)}
                    scroll={false}
                    className={`relative -mb-px rounded-t-xl border px-4 py-2 text-[14px] font-semibold ${
                      on ? "z-10 border-line border-b-card bg-card text-accent" : "border-transparent bg-black/[0.04] text-text-secondary hover:text-accent"
                    }`}
                  >
                    {label}
                  </Link>
                );
              })}
            </div>
          )}
          <div className={guides ? "rounded-2xl border border-line bg-card px-5 py-5 sm:px-6" : "mt-4"}>
            {showGuide ? (
              w.guide.trim() ? (
                <Markdown>{w.guide}</Markdown>
              ) : (
                <p className="text-[14px] text-muted">No guide for this week yet.</p>
              )
            ) : (
              <>
                {w.goals.trim() && (
                  <div className="mb-5 px-1 text-text">
                    <Markdown>{w.goals}</Markdown>
                  </div>
                )}
                <Readings readings={readingsOf(w.number)} logs={[]} editable={false} />
                {w.nextWeek.trim() && <NextWeek text={w.nextWeek} />}
              </>
            )}
          </div>
        </article>
      </div>
    );
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-paper">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <span className="flex items-center gap-3">
            <TaisiMark detail="compact" className="h-7 w-7 shrink-0" />
            <span>
              <span className="block text-[16px] leading-tight font-semibold">{guides ? "Curriculum and facilitator guides" : "Curriculum"}</span>
              <span className="block text-[12.5px] text-muted">TAISI Fellowship</span>
            </span>
          </span>
          <Link href="/login" className="btn btn-secondary px-3 py-1.5 text-[13px]">
            Sign in
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-[1200px] px-4 pt-6 pb-28 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Curriculum" className="inline-flex rounded-xl border border-line bg-card p-1">
            {CURRICULA.map((c) => {
              const on = c.slug === curriculum?.slug;
              return (
                <Link
                  key={c.slug}
                  role="tab"
                  aria-selected={on}
                  href={href({ track: c.slug, ...(week && { week }), ...(guides && view === "guide" && { view }) })}
                  scroll={false}
                  className={`rounded-[10px] px-4 py-2 text-[14px] font-semibold ${on ? "bg-accent text-white" : "text-text-secondary hover:text-accent"}`}
                >
                  {c.title.replace(/ track$/, " curriculum")}
                </Link>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {pdfWeek && (
              <a href={`${base}/print?${new URLSearchParams({ track: curriculum.slug, week: pdfWeek })}`} target="_blank" className="btn btn-secondary gap-1.5 px-3 py-1.5 text-[13px]">
                <PdfIcon />
                Week {pdfWeek} as PDF
              </a>
            )}
            <a href={`${base}/print?${new URLSearchParams({ track: curriculum.slug })}`} target="_blank" className="btn btn-secondary gap-1.5 px-3 py-1.5 text-[13px]">
              <PdfIcon />
              Whole curriculum as PDF
            </a>
          </div>
        </div>
        {body}
      </main>
    </>
  );
}

function PdfIcon() {
  return (
    <svg width="13" height="14" viewBox="0 0 13 14" aria-hidden>
      <path d="M2 1.5h6l3 3V12.5H2z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M6.5 6v4M4.8 8.4l1.7 1.7 1.7-1.7" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
