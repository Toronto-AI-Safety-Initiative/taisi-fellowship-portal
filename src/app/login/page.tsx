import { redirect } from "next/navigation";
import AuthShell from "@/components/AuthShell";
import { getViewer } from "@/lib/data";
import LoginForm from "./LoginForm";

export const metadata = { title: "Sign in | TAISI Fellowship Portal" };

export default async function LoginPage() {
  if (await getViewer()) redirect("/");
  return (
    <AuthShell title="Sign in" intro="Your readings, notes and cohort for the TAISI fellowship.">
      <LoginForm />
    </AuthShell>
  );
}
