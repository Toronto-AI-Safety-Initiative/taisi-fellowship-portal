import Link from "next/link";

// `opens` is when a locked week opens, like "Oct 3", if known. Locked weeks
// show a lock and their topic.
// `soon` marks a week facilitators can't see released yet: "Coming soon".
// `empty` greys out a week with nothing in it yet (no lock).
export type WeekTab = { number: number; title: string; available: boolean; href: string; opens?: string; locked?: boolean; soon?: boolean; empty?: boolean };

// Weeks down the side on wide screens, across the top on phones.
// `resetScroll` scrolls to the top on switching weeks (the portal keeps the
// place instead).
export default function WeekMenu({ weeks, selected, current, resetScroll = false }: { weeks: WeekTab[]; selected: number; current: number | null; resetScroll?: boolean }) {
  return (
    <nav aria-label="Weeks" className="lg:sticky lg:top-24">
      <ul className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
        {weeks.map((w) => {
          const isSelected = w.number === selected;
          const body = (
            <>
              <span className="flex items-center gap-2 text-[14px] font-semibold">
                Week {w.number}
                {w.number === current && (
                  <span className="rounded-full bg-amber-mist px-1.5 py-px text-[10.5px] font-semibold text-plum-deep">now</span>
                )}
              </span>
              {w.empty ? (
                <span className="block truncate text-[12.5px] font-normal">{w.title || "No readings yet"}</span>
              ) : w.soon ? (
                <span className="block truncate text-[12.5px] font-normal">Coming soon</span>
              ) : w.available ? (
                <span className="flex min-w-0 items-center gap-1.5 text-[12.5px] font-normal">

                  {w.locked && <Lock />}

                  <span className="truncate">{w.title || " "}</span>

                </span>
              ) : (
                <span className="flex min-w-0 items-center gap-1.5 text-[12.5px] font-normal" title={w.opens ? `Opens ${w.opens}` : "Locked"}>
                  <Lock />
                  <span className="truncate">{w.title || w.opens}</span>
                </span>
              )}
            </>
          );
          const base = "block min-w-[128px] rounded-xl px-3 py-2 lg:min-w-0";
          return (
            <li key={w.number} className="shrink-0">
              {w.available ? (
                <Link
                  href={w.href}
                  scroll={resetScroll}
                  aria-current={isSelected ? "page" : undefined}
                  className={`${base} ${isSelected ? "bg-card text-accent shadow-[0_1px_0_rgba(90,60,30,0.08)] ring-1 ring-line" : "text-text-secondary hover:bg-card/60 hover:text-accent"}`}
                >
                  {body}
                </Link>
              ) : (
                <span className={`${base} text-muted/60`} aria-disabled>
                  {body}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function Lock() {
  return (
    <svg width="11" height="12" viewBox="0 0 11 12" role="img" aria-label="Locked" className="shrink-0">
      <rect x="1" y="5" width="9" height="6.5" rx="1.5" fill="currentColor" />
      <path d="M3 5V3.5a2.5 2.5 0 0 1 5 0V5" fill="none" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}
