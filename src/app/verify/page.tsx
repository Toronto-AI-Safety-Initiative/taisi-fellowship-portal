import Link from "next/link";
import AuthShell from "@/components/AuthShell";
import { readSetup } from "@/lib/auth";
import { getRoster } from "@/lib/data";
import SetPasswordForm from "./SetPasswordForm";

export const metadata = { title: "Choose a password | TAISI Fellowship Portal" };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const raw = (await searchParams).token;
  const token = readSetup(raw);
  if (!raw || !token) {
    return (
      <AuthShell title="This link has expired" intro="Links work for two hours and only once. Start again and we'll send a fresh one.">
        <Link href="/setup" className="btn btn-primary">
          Get a new link
        </Link>
      </AuthShell>
    );
  }

  const roster = await getRoster();
  const people = token.role === "fellow" ? roster.fellows : token.role === "facilitator" ? roster.facilitators : [];
  const person = people.find((p) => p.id === token.person);
  const cohorts = roster.cohorts.filter((c) => person?.cohortIds.includes(c.id)).map((c) => c.label);
  const reset = token.fp !== "";
  const who = token.role === "admin" ? "the TAISI admin view" : person?.name || "you";

  return (
    <AuthShell
      title={reset ? "Choose a new password" : "Choose a password"}
      intro={
        <>
          {reset ? "For" : "Setting up the account for"} <strong className="text-text">{who}</strong>
          {token.role === "facilitator" ? ", facilitator" : ""}
          {cohorts.length ? ` (${cohorts.join(", ")})` : ""}. You'll sign in with <strong className="text-text">{token.email}</strong>.
        </>
      }
    >
      <SetPasswordForm token={raw} email={token.email} />
    </AuthShell>
  );
}
