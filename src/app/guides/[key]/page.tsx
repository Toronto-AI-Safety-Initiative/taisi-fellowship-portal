import { notFound } from "next/navigation";
import { checkGuidesKey } from "@/lib/auth";
import CurriculumPage from "../../curriculum/CurriculumPage";

// The private link (copied from the admin Links tab): both curricula with
// every week's facilitator guide, including weeks not published yet. No
// account needed; anyone without the key gets a 404.

export const metadata = { title: "Curriculum and facilitator guides | TAISI Fellowship", robots: { index: false, follow: false } };

export default async function Guides({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ track?: string; week?: string; view?: string }> }) {
  const [{ key }, { track, week, view }] = await Promise.all([params, searchParams]);
  if (!checkGuidesKey(key)) notFound();
  return <CurriculumPage base={`/guides/${key}`} track={track} week={week} view={view} guides />;
}
