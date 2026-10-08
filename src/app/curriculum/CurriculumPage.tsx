import Link from "next/link";
import { NextWeek } from "@/components/NextWeek";
import Markdown from "@/components/Markdown";
import Readings from "@/components/Readings";
import TaisiMark from "@/components/TaisiMark";
import { forTrack, getContent, liveContent, weekForTrack } from "@/lib/data";
import { CURRICULA } from "@/lib/schema";
import CurriculumTabs from "./CurriculumTabs";

// Both curricula as two tabs: the public /curriculum (published weeks only),
// and the private /guides/<key>, which adds each week's facilitator guide and
// the weeks not published yet, as facilitators see them.
export default async function CurriculumPage({ track, guides = false }: { track?: string; guides?: boolean }) {
  const content = await getContent();

  const tabs = CURRICULA.map((curriculum) => {
    const live = liveContent(content, guides, curriculum.track);
    const weeks = live.weeks.map((w) => weekForTrack(w, curriculum.track));
    return {
      slug: curriculum.slug,
      label: curriculum.title.replace(/ track$/, " curriculum"),
      content: (
        <>
          {weeks.length > 1 && (
            <nav aria-label="Weeks" className="mt-6 flex flex-wrap gap-1.5">
              {weeks.map((w) => (
                <a
                  key={w.number}
                  href={`#${curriculum.slug}-week-${w.number}`}
                  className="rounded-[10px] px-3 py-1.5 text-[14px] font-semibold text-text-secondary hover:text-accent"
                >
                  Week {w.number}
                </a>
              ))}
            </nav>
          )}
          {weeks.length === 0 && <p className="mt-6 text-[15px] text-muted">Nothing has been published yet.</p>}
          {weeks.map((w) => (
            <section key={w.number} id={`${curriculum.slug}-week-${w.number}`} className="mt-10 scroll-mt-6">
              <h2 className="text-[22px] font-semibold">
                Week {w.number}
                {w.title && <span className="font-normal text-text-secondary">: {w.title}</span>}
                {w.draft && <span className="ml-2 align-middle rounded-full bg-black/[0.06] px-2 py-0.5 text-[12px] font-semibold text-text-secondary">Not published yet</span>}
              </h2>
              {w.goals.trim() && (
                <div className="mt-3 px-1 text-text">
                  <Markdown>{w.goals}</Markdown>
                </div>
              )}
              <div className="mt-5">
                <Readings readings={live.readings.filter((r) => r.week === w.number && forTrack(r, curriculum.track))} logs={[]} editable={false} />
              </div>
              {w.nextWeek.trim() && <NextWeek text={w.nextWeek} />}
              {guides && (
                <div className="card mt-6 px-5 py-4">
                  <p className="text-[12px] font-semibold tracking-[0.1em] text-muted uppercase">Facilitator guide</p>
                  {w.guide.trim() ? (
                    <div className="mt-2">
                      <Markdown>{w.guide}</Markdown>
                    </div>
                  ) : (
                    <p className="mt-2 text-[14px] text-muted">No guide for this week yet.</p>
                  )}
                </div>
              )}
            </section>
          ))}
        </>
      ),
    };
  });

  return (
    <>
      <header className="border-b border-line bg-paper/90">
        <div className="mx-auto flex max-w-[860px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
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
      <main className="mx-auto max-w-[860px] px-4 pt-6 pb-28 sm:px-6">
        <CurriculumTabs tabs={tabs} initial={tabs.some((t) => t.slug === track) ? track! : ""} />
      </main>
    </>
  );
}
