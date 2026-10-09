import { notFound } from "next/navigation";
import { checkGuidesKey } from "@/lib/auth";
import CurriculumPrint from "../../../curriculum/CurriculumPrint";

export const metadata = { title: "Curriculum and facilitator guides PDF | TAISI Fellowship", robots: { index: false, follow: false } };

export default async function Print({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ track?: string; week?: string }> }) {
  const [{ key }, { track, week }] = await Promise.all([params, searchParams]);
  if (!checkGuidesKey(key)) notFound();
  return <CurriculumPrint track={track} week={week} guides />;
}
