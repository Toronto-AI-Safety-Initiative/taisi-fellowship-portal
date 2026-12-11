import { Hanken_Grotesk, Source_Serif_4 } from "next/font/google";
import Link from "next/link";
import Markdown from "@/components/Markdown";
import { NextWeek } from "@/components/NextWeek";
import Readings from "@/components/Readings";
import TaisiMark from "@/components/TaisiMark";
import WeekMenu from "@/components/WeekMenu";
import CurriculumPanel from "./CurriculumPanel";
import { forCohort, forTrack, getContent, liveContent, weekForTrack } from "@/lib/data";
import { CURRICULA } from "@/lib/schema";
import "./site-look.css";

// The public page wears the new taisi.ca look (site-look.css); the private
// guides page keeps the portal's.
const serif = Source_Serif_4({ subsets: ["latin"], weight: "400", variable: "--font-site-serif", display: "swap" });
const sans = Hanken_Grotesk({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-site-sans", display: "swap" });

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
  const site = !guides;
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
    // The weeks either side that can be opened, for the arrows on the public page.
    const at = w ? filled.indexOf(w) : -1;
    const prev = at > 0 ? filled[at - 1] : undefined;
    const next = at >= 0 ? filled[at + 1] : undefined;

    body = !w ? (
      <p className="mt-8 text-[15px] text-muted">Nothing has been published yet.</p>
    ) : (
      <div className="cur-grid mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[180px_minmax(0,1fr)] lg:gap-7">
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
          <div className="cur-head">
            {/* The PDFs sit in the week's top right corner on the public page: this week, and every week. */}
            {site && (
              <div className="cur-pdfs">
                <a href={`${base}/print?${new URLSearchParams({ track: curriculum.slug, week: String(w.number) })}`} target="_blank" title={`Week ${w.number} as PDF`} aria-label={`Week ${w.number} as PDF`}>
                  <PdfIcon />
                  <span>Week {w.number}</span>
                </a>
                <a href={`${base}/print?${new URLSearchParams({ track: curriculum.slug })}`} target="_blank" title="Whole curriculum as PDF" aria-label="Whole curriculum as PDF">
                  <PdfIcon all />
                  <span>All weeks</span>
                </a>
              </div>
            )}
            {/* The intro fellowship's shard, split into a piece per week (scripts/make-week-shards.mjs), this week's painted in. */}
            {site && <img className="cur-shard" src={w.number >= 0 && w.number <= 6 ? `/site/shard-week-${w.number}.svg` : "/site/shard-4.svg"} alt="" />}
            {site ? (
              <div className="cur-step-row">
                <StepLink href={prev && weekHref(prev.number)} label={prev && `Previous week: Week ${prev.number}`} dir="prev" />
                <p className="cur-kicker">Week {w.number}</p>
                <StepLink href={next && weekHref(next.number)} label={next && `Next week: Week ${next.number}`} dir="next" />
              </div>
            ) : (
              <p className="cur-kicker text-[12px] font-semibold tracking-[0.14em] text-muted uppercase">Week {w.number}</p>
            )}
            <h1 className="cur-title mt-0.5 text-[21px] leading-snug font-semibold">
              {w.title}
              {w.draft && <span className="ml-2 rounded-full bg-black/[0.06] px-2 py-0.5 align-middle text-[12px] font-semibold text-text-secondary">Not published yet</span>}
            </h1>
          </div>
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
                {site && (prev || next) && (
                  <nav className="cur-pager" aria-label="Previous and next week">
                    {prev ? (
                      <Link href={weekHref(prev.number)} className="is-prev">
                        <span className="cur-pager-dir"><Arrow dir="prev" /> Previous week</span>
                        <span className="cur-pager-week">Week {prev.number}: {prev.title}</span>
                      </Link>
                    ) : (
                      <span />
                    )}
                    {next && (
                      <Link href={weekHref(next.number)} className="is-next">
                        <span className="cur-pager-dir">Next week <Arrow dir="next" /></span>
                        <span className="cur-pager-week">Week {next.number}: {next.title}</span>
                      </Link>
                    )}
                  </nav>
                )}
              </>
            )}
          </div>
        </article>
      </div>
    );
  }

  return (
    <div className={site ? `site-look is-${curriculum.slug} ${serif.variable} ${sans.variable}` : undefined}>
      <header className="cur-header sticky top-0 z-30 border-b border-line bg-paper">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <span className="flex items-center gap-3">
            <TaisiMark detail="compact" className="h-7 w-7 shrink-0" />
            <span>
              <span className="cur-brand block text-[16px] leading-tight font-semibold">{guides ? "Curriculum and facilitator guides" : "Curriculum"}</span>
              <span className="cur-sub block text-[12.5px] text-muted">{site ? "TAISI Intro Fellowship" : "TAISI Fellowship"}</span>
            </span>
          </span>
          {/* The public page is for anyone, so it has no sign-in. */}
          {!site && (
            <Link href="/login" className="btn btn-secondary px-3 py-1.5 text-[13px]">
              Sign in
            </Link>
          )}
        </div>
      </header>
      <main className="cur-main mx-auto max-w-[1200px] px-4 pt-6 pb-28 sm:px-6">
        {site && (
          <>
            {/* Each track has its own colours: technical lilac, governance rose and gold. */}
            <img className="cur-wash is-top" src={curriculum.slug === "governance" ? "/site/wash-portrait-rose.svg" : "/site/wash-portrait-lilac.svg"} alt="" />
            <img className="cur-wash is-low" src={curriculum.slug === "governance" ? "/site/wash-portrait-gold.svg" : "/site/wash-portrait-lilac.svg"} alt="" />
          </>
        )}
        <div className="cur-toolbar flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Curriculum" className="cur-tracks inline-flex rounded-xl border border-line bg-card p-1">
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
          {!site && (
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
          )}
        </div>
        {/* On the public page the weeks and the week sit in one panel under the track tabs, like file tabs. */}
        {site ? <CurriculumPanel>{body}</CurriculumPanel> : body}
      </main>
    </div>
  );
}

// The small arrows either side of "Week N" above the title. A week at
// either end gets an empty space, so the label doesn't move.
function StepLink({ href, label, dir }: { href?: string; label?: string; dir: "prev" | "next" }) {
  if (!href) return <span className="cur-step is-off" aria-hidden><Arrow dir={dir} /></span>;
  return (
    <Link href={href} className="cur-step" aria-label={label} title={label}>
      <Arrow dir={dir} />
    </Link>
  );
}

function Arrow({ dir }: { dir: "prev" | "next" }) {
  return (
    <svg width="14" height="12" viewBox="0 0 14 12" aria-hidden>
      <path d={dir === "prev" ? "M13 6H1.5M6 1.5L1.5 6 6 10.5" : "M1 6h11.5M8 1.5L12.5 6 8 10.5"} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// A page with a download arrow; `all` adds a second page behind it.
function PdfIcon({ all = false }: { all?: boolean }) {
  return (
    <svg width={all ? 16 : 13} height="14" viewBox={all ? "0 0 16 14" : "0 0 13 14"} aria-hidden>
      {all && <path d="M4.5 1.5V0.8h6l3 3v8.4h-1" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" opacity="0.6" />}
      <path d="M2 1.5h6l3 3V12.5H2z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M6.5 6v4M4.8 8.4l1.7 1.7 1.7-1.7" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
