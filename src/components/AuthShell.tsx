import TaisiMark from "./TaisiMark";

// Purple ground with the skyline, and a plain white panel for the form.
export default function AuthShell({ title, intro, children }: { title: string; intro?: React.ReactNode; children: React.ReactNode }) {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-plum px-4 py-16">
      <div className="skyline pointer-events-none absolute inset-0" aria-hidden />
      <div className="rise relative w-full max-w-[440px]">
        <div className="mb-6 flex items-center gap-3 text-white">
          <TaisiMark variant="on-dark" detail="compact" className="h-8 w-8" />
          <span className="text-[15px] font-semibold tracking-wide">TAISI Fellowship</span>
        </div>
        <div className="rounded-[20px] bg-card px-6 py-7 shadow-[0_24px_60px_rgba(27,6,48,0.35)] sm:px-8">
          <h1 className="text-2xl font-semibold">{title}</h1>
          {intro && <div className="mt-2 text-[15px] leading-relaxed text-text-secondary">{intro}</div>}
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </main>
  );
}
