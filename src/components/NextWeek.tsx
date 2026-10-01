import Markdown from "./Markdown";

// A peek at next week: a link near the top of the week's page, and the peek
// itself at the bottom, marked as subject to change.
export function NextWeekLink() {
  return (
    <a href="#next-week" className="mb-5 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-accent hover:underline">
      Preview next week
      <svg width="11" height="12" viewBox="0 0 11 12" aria-hidden>
        <path d="M5.5 1v9.5M1.5 6.5l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    </a>
  );
}

export function NextWeek({ text }: { text: string }) {
  return (
    <section id="next-week" className="mt-10 scroll-mt-24 rounded-[14px] border border-dashed border-line px-5 py-4">
      <h3 className="flex flex-wrap items-baseline gap-2 text-[12px] font-semibold tracking-[0.14em] text-muted uppercase">
        A peek at next week
        <span className="rounded-full bg-amber-mist px-2 text-[11px] leading-[18px] font-semibold tracking-normal text-plum-deep normal-case">Subject to change</span>
      </h3>
      <div className="mt-2 text-text-secondary">
        <Markdown>{text}</Markdown>
      </div>
    </section>
  );
}
