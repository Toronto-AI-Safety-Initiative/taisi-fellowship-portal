import Link from "next/link";
import { redirect } from "next/navigation";
import FinalFeedback from "@/components/FinalFeedback";
import TaisiMark from "@/components/TaisiMark";
import { getViewer, surveyWeeks } from "@/lib/data";

export const metadata = { title: "End of fellowship feedback | TAISI Fellowship" };

// The end of fellowship feedback on a page of its own, opened from a
// fellow's week 6 page and their top bar. Fellows only.
export default async function FinalFeedbackPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  if (viewer.account.role !== "fellow") redirect("/");
  const cohort = viewer.cohorts[0] ?? null;
  const weeks = await surveyWeeks(cohort?.track ?? "", cohort?.id ?? "");
  return (
    <>
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-[720px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <span className="flex items-center gap-3">
            <TaisiMark detail="compact" className="h-7 w-7 shrink-0" />
            <span className="text-[16px] font-semibold">TAISI Fellowship</span>
          </span>
          <Link href="/?week=6" className="text-[14px] font-semibold text-accent hover:underline">
            Back to the portal
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-[720px] px-4 pt-8 pb-28 sm:px-6">
        <h1 className="text-[26px] font-semibold">End of fellowship feedback</h1>
        {viewer.preview && <p className="mt-1 text-[14px] text-muted">Preview as a fellow. Nothing here is saved.</p>}
        <div className="mt-6">
          <FinalFeedback cohortId={cohort?.id ?? null} weeks={weeks} page />
        </div>
      </main>
    </>
  );
}
