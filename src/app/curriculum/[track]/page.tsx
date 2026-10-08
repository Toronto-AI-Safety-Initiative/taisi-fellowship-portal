import Link from "next/link";
import { notFound } from "next/navigation";
import { NextWeek } from "@/components/NextWeek";
import Markdown from "@/components/Markdown";
import Readings from "@/components/Readings";
import TaisiMark from "@/components/TaisiMark";
import { forTrack, getContent, liveContent, weekForTrack } from "@/lib/data";
import { CURRICULA } from "@/lib/schema";

// A track's curriculum for anyone with the link, no account needed: for
// fellows whose sign-in isn't working or is waiting on approval. Only what's
// published: each week's intro and readings, never facilitator guides.

export async function generateMetadata({ params }: { params: Promise<{ track: string }> }) {
  const { track } = await params;
  const curriculum = CURRICULA.find((c) => c.slug === track);
  return { title: curriculum ? `${curriculum.title} curriculum | TAISI Fellowship` : "TAISI Fellowship" };
}

export default async function Curriculum({ params }: { params: Promise<{ track: string }> }) {
  const { track } = await params;
  const curriculum = CURRICULA.find((c) => c.slug === track);
  if (!curriculum) notFound();
  const live = liveContent(await getContent(), false, curriculum.track);
  const weeks = live.weeks.map((w) => weekForTrack(w, curriculum.track));
  const readings = live.readings;

  return (
    <>
      <header className="border-b border-line bg-paper/90">
        <div className="mx-auto flex max-w-[860px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <span className="flex items-center gap-3">
            <TaisiMark detail="compact" className="h-7 w-7 shrink-0" />
            <span>
              <span className="block text-[16px] leading-tight font-semibold">{curriculum.title} curriculum</span>
              <span className="block text-[12.5px] text-muted">TAISI Fellowship</span>
            </span>
          </span>
          <Link href="/login" className="btn btn-secondary px-3 py-1.5 text-[13px]">
            Sign in
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-[860px] px-4 pt-6 pb-28 sm:px-6">
        {weeks.length > 1 && (
          <nav aria-label="Weeks" className="flex flex-wrap gap-1.5">
            {weeks.map((w) => (
              <a key={w.number} href={`#week-${w.number}`} className="rounded-[10px] px-3 py-1.5 text-[14px] font-semibold text-text-secondary hover:text-accent">
                Week {w.number}
              </a>
            ))}
          </nav>
        )}
        {weeks.length === 0 && <p className="mt-6 text-[15px] text-muted">Nothing has been published yet.</p>}
        {weeks.map((w) => (
          <section key={w.number} id={`week-${w.number}`} className="mt-10 scroll-mt-6">
            <h2 className="text-[22px] font-semibold">
              Week {w.number}
              {w.title && <span className="font-normal text-text-secondary">: {w.title}</span>}
            </h2>
            {w.goals.trim() && (
              <div className="mt-3 px-1 text-text">
                <Markdown>{w.goals}</Markdown>
              </div>
            )}
            <div className="mt-5">
              <Readings readings={readings.filter((r) => r.week === w.number && forTrack(r, curriculum.track))} logs={[]} editable={false} />
            </div>
            {w.nextWeek.trim() && <NextWeek text={w.nextWeek} />}
          </section>
        ))}
      </main>
    </>
  );
}
