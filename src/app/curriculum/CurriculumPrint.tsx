import Markdown from "@/components/Markdown";
import { forCohort, forTrack, getContent, liveContent, sortReadings, weekForTrack, type Reading } from "@/lib/data";
import { CURRICULA } from "@/lib/schema";
import AutoPrint from "./AutoPrint";

// A plain, printable copy of one week or a whole track, opened from the
// curriculum pages' PDF buttons: the browser's print dialog saves it as a
// PDF. The private guides link's copy includes each week's facilitator guide
// and the weeks not published yet.
export default async function CurriculumPrint({ track, week, guides = false }: { track?: string; week?: string; guides?: boolean }) {
  const curriculum = CURRICULA.find((c) => c.slug === track) ?? CURRICULA[0];
  const live = liveContent(await getContent(), guides, curriculum.track);
  const readingsOf = (n: number) => sortReadings(live.readings.filter((r) => r.week === n && forTrack(r, curriculum.track) && forCohort(r, "")));
  const weeks = live.weeks
    .map((w) => weekForTrack(w, curriculum.track))
    .filter((w) => readingsOf(w.number).length > 0 && (!week || String(w.number) === week));

  return (
    <main className="mx-auto max-w-[760px] bg-white px-6 py-8 text-[14px] leading-relaxed text-black print:max-w-none print:p-0">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <p className="text-[12px] font-semibold tracking-[0.12em] text-neutral-500 uppercase">TAISI Fellowship</p>
          <h1 className="text-[22px] font-semibold">
            {curriculum.title.replace(/ track$/, " curriculum")}
            {week && weeks[0] ? `, week ${weeks[0].number}` : ""}
          </h1>
        </div>
        <AutoPrint />
      </div>
      {weeks.length === 0 && <p>Nothing has been published yet.</p>}
      {weeks.map((w, i) => (
        <section key={w.number} className={i > 0 ? "mt-10 break-before-page" : ""}>
          <h2 className="text-[19px] font-semibold">
            Week {w.number}
            {w.title && `: ${w.title}`}
          </h2>
          {w.goals.trim() && (
            <div className="mt-2">
              <Markdown>{w.goals}</Markdown>
            </div>
          )}
          <ReadingList readings={readingsOf(w.number)} />
          {guides && w.guide.trim() && (
            <div className="mt-6 break-inside-avoid-page border-t border-neutral-300 pt-4">
              <h3 className="text-[15px] font-semibold">Facilitator guide</h3>
              <div className="mt-1">
                <Markdown>{w.guide}</Markdown>
              </div>
            </div>
          )}
        </section>
      ))}
    </main>
  );
}

// Each section's readings with their headings, the parts of a series under
// it, and readings that can stand in for one listed after it.
function ReadingList({ readings }: { readings: Reading[] }) {
  const top = readings.filter((r) => !r.partOf && !r.insteadOf);
  const sections = [...new Set(top.map((r) => r.section))];
  const item = (r: Reading, prefix = "") => (
    <li key={r.id} className="mt-1.5 break-inside-avoid">
      {prefix}
      <a href={r.url} className="font-semibold text-black underline decoration-neutral-400">
        {r.title}
      </a>
      {r.time && <span className="text-neutral-600"> · {r.time}</span>}
      {r.url && <span className="block text-[11.5px] break-all text-neutral-500">{r.url}</span>}
      {r.note && <span className="block text-neutral-700">{r.note}</span>}
      {readings.some((p) => p.partOf === r.id) && <ul className="ml-5 list-disc">{readings.filter((p) => p.partOf === r.id).map((p) => item(p))}</ul>}
      {readings.some((p) => p.insteadOf === r.id) && <ul className="ml-5">{readings.filter((p) => p.insteadOf === r.id).map((p) => item(p, "Or instead: "))}</ul>}
    </li>
  );
  return (
    <>
      {sections.map((section) => {
        const rows = top.filter((r) => r.section === section);
        const headings = [...new Set(rows.map((r) => r.heading))];
        return (
          <div key={section} className="mt-5">
            <h3 className="text-[12px] font-semibold tracking-[0.12em] text-neutral-500 uppercase">{section}</h3>
            {headings.map((h) => (
              <div key={h}>
                {h && <p className="mt-3 font-semibold">{h}</p>}
                <ul>{rows.filter((r) => r.heading === h).map((r) => item(r))}</ul>
              </div>
            ))}
          </div>
        );
      })}
    </>
  );
}
