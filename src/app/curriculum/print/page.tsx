import CurriculumPrint from "../CurriculumPrint";

export const metadata = { title: "Curriculum PDF | TAISI Fellowship" };

export default async function Print({ searchParams }: { searchParams: Promise<{ track?: string; week?: string }> }) {
  const { track, week } = await searchParams;
  return <CurriculumPrint track={track} week={week} />;
}
