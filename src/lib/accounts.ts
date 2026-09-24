import "server-only";
import { fingerprint, signSetup, type Role } from "./auth";
import { getAccounts, getRoster, type Person } from "./data";
import { sendSetupEmail } from "./email";

export async function everyone() {
  const [roster, accounts] = await Promise.all([getRoster(), getAccounts()]);
  const people: Person[] = [...roster.fellows, ...roster.facilitators];
  return { roster, accounts, people };
}

// Sends the link that lets someone set a password: a first-time setup, or a
// reset for an existing account.
export async function sendSetupLink(
  request: Request,
  { email, role, personId, name, currentHash }: { email: string; role: Role; personId: string; name: string; currentHash: string },
) {
  const token = signSetup({ email, role, person: personId, fp: fingerprint(currentHash) });
  const link = `${new URL(request.url).origin}/verify?token=${encodeURIComponent(token)}`;
  await sendSetupEmail({ to: email, name, link, reset: !!currentHash });
}
