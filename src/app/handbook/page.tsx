import { readFile } from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import { redirect } from "next/navigation";
import Markdown from "@/components/Markdown";
import PreviewFrame from "@/components/PreviewFrame";
import Menu from "@/components/Menu";
import TopBar from "@/components/TopBar";
import { getViewer } from "@/lib/data";

export const metadata = { title: "Facilitation handbook | TAISI Fellowship Portal" };

// The general part of the facilitator guide. It changes rarely, so it lives
// in the repo as content/handbook.md rather than in Airtable.
export default async function Handbook() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  if (viewer.account.role !== "facilitator") redirect("/");
  const text = await readFile(path.join(process.cwd(), "content", "handbook.md"), "utf8");

  return (
    <>
      {viewer.preview && <PreviewFrame />}
      <TopBar title="Facilitation handbook" subtitle={viewer.person.name}>
        <Menu items={[]} />
      </TopBar>
      <main className="mx-auto max-w-[760px] px-4 pt-8 pb-28 sm:px-6 sm:pt-10">
        <Link href="/" className="text-[14px] font-semibold text-accent hover:underline">
          Back to your cohort
        </Link>
        <div className="card mt-4 px-6 py-6 sm:px-8">
          <Markdown>{text}</Markdown>
        </div>
      </main>
    </>
  );
}
