import CurriculumPage from "./CurriculumPage";

// Both curricula for anyone with the link, no account needed, as two tabs.
// Neither is picked until the visitor picks one (or arrives from
// /technical or /governance). Only what's published: each week's intro and
// readings, never facilitator guides.

export const metadata = { title: "Curriculum | TAISI Fellowship" };

export default async function Curriculum({ searchParams }: { searchParams: Promise<{ track?: string }> }) {
  const { track } = await searchParams;
  return <CurriculumPage track={track} />;
}
