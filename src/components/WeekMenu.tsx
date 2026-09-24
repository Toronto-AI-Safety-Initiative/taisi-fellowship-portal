import Link from "next/link";

export type WeekTab = { number: number; title: string; available: boolean; href: string };

// Weeks down the side on wide screens, across the top on phones.
export default function WeekMenu({ weeks, selected, current }: { weeks: WeekTab[]; selected: number; current: number | null }) {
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
              <span className="block truncate text-[12.5px] font-normal">{w.available ? w.title || " " : "Coming soon"}</span>
            </>
          );
          const base = "block min-w-[128px] rounded-xl px-3 py-2 lg:min-w-0";
          return (
            <li key={w.number} className="shrink-0">
              {w.available ? (
                <Link
                  href={w.href}
                  scroll={false}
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
