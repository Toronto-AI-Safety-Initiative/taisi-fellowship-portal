import AuthShell from "@/components/AuthShell";
import SetupFlow from "./SetupFlow";

export const metadata = { title: "Set up your account | TAISI Fellowship Portal" };

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  const reset = (await searchParams).reset === "1";
  return (
    <AuthShell
      title={reset ? "Reset your password" : "Set up your account"}
      intro={
        reset
          ? "Enter the email you sign in with and we'll send you a link to choose a new password."
          : "Enter the email you applied with. We'll send you a link to confirm it and choose a password."
      }
    >
      <SetupFlow />
    </AuthShell>
  );
}
