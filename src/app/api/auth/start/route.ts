import { NextResponse } from "next/server";
import { fail, readJson } from "@/lib/api";
import { looksLikeEmail, maskEmail, normalizeEmail, tooMany } from "@/lib/auth";
import { everyone, sendSetupLink } from "@/lib/accounts";
import { EmailNotConfigured } from "@/lib/email";
import { isStaffEmail } from "@/lib/schema";

// Setting up or resetting a password. The email decides everything:
// an existing account gets a reset link, a @taisi.ca address gets an admin
// account, and an email on the roster (a facilitator's, or one a fellow
// applied with) gets a setup link for that person.
export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    const email = normalizeEmail(body?.email);
    if (!looksLikeEmail(email)) return fail(400, "Enter a valid email address.");
    if (tooMany(`start:${email}`, 5, 15 * 60e3)) return fail(429, "Too many tries for that email. Wait a few minutes.");

    const { accounts, people } = await everyone();
    const account = accounts.find((a) => a.email === email);
    if (account) {
      const person = people.find((p) => p.role === account.role && p.id === account.personId);
      await sendSetupLink(request, {
        email,
        role: account.role,
        personId: account.personId,
        name: person?.name ?? email,
        currentHash: account.hash,
      });
      return NextResponse.json({ status: "sent", reset: true });
    }

    if (isStaffEmail(email)) {
      await sendSetupLink(request, { email, role: "admin", personId: "", name: email.split("@")[0], currentHash: "" });
      return NextResponse.json({ status: "sent", reset: false });
    }

    const person = people.find((p) => p.emails.includes(email));
    if (!person) return NextResponse.json({ status: "unknown" });

    // Their record already has an account under another of their emails.
    const owner = accounts.find((a) => a.role === person.role && a.personId === person.id);
    if (owner) return NextResponse.json({ status: "taken", hint: maskEmail(owner.email) });

    await sendSetupLink(request, { email, role: person.role, personId: person.id, name: person.name, currentHash: "" });
    return NextResponse.json({ status: "sent", reset: false });
  } catch (err) {
    console.error(err);
    if (err instanceof EmailNotConfigured) return fail(503, "Sign-up emails aren't working yet. Email julian@taisi.ca and we'll set you up.");
    return fail(500, "Something went wrong on our end. Try again in a minute.");
  }
}
