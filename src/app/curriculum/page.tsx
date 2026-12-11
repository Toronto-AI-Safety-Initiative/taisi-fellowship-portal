import CurriculumPage from "./CurriculumPage";

// Both curricula for anyone with the link, no account needed. Only what's
// published: each week's intro and readings, never facilitator guides.

export const metadata = { title: "Curriculum | TAISI Intro Fellowship" };

export default async function Curriculum({ searchParams }: { searchParams: Promise<{ track?: string; week?: string }> }) {
  const { track, week } = await searchParams;
  return <CurriculumPage base="/curriculum" track={track} week={week} />;
}
