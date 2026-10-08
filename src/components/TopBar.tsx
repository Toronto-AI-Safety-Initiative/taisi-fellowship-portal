import Link from "next/link";
import TaisiMark from "./TaisiMark";

// The one bar across the top of every signed-in page: which cohort you're
// in on the left, and everything you act on (next meeting, inbox, forms,
// the More menu with Sign out) on the right. On a phone the title shares
// its row with the buttons that fit, and the rest wrap underneath. `track` and `role` sit beside the title.
export default function TopBar({
  title,
  subtitle,
  track,
  role,
  children,
}: {
  title: string;
  subtitle?: string;
  track?: string;
  role?: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="z-40 border-b border-line bg-paper sm:sticky sm:top-0 sm:bg-paper/90 sm:backdrop-blur">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex min-w-0 items-center gap-3">
          <TaisiMark detail="compact" className="h-7 w-7 shrink-0" />
          <span className="min-w-0">
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="truncate text-[16px] leading-tight font-semibold">{title}</span>
              {track && <span className="shrink-0 rounded-full bg-accent/10 px-2 text-[12px] leading-[20px] font-semibold text-accent">{track}</span>}
              {role && <span className="shrink-0 text-[13px] text-muted">{role}</span>}
            </span>
            {subtitle && <span className="block truncate text-[12.5px] text-muted">{subtitle}</span>}
          </span>
        </Link>
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-3">{children}</div>
      </div>
    </header>
  );
}
