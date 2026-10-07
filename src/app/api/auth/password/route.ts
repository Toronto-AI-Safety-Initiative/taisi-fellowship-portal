import { NextResponse } from "next/server";
import { fail, readJson } from "@/lib/api";
import { create, expire, update } from "@/lib/airtable";
import { fingerprint, hashPassword, readSetup } from "@/lib/auth";
import { everyone } from "@/lib/accounts";
import { F, T, isStaffEmail } from "@/lib/schema";
import { setSessionCookie } from "@/lib/session";

const ROLE_LABEL = { fellow: "Fellow", facilitator: "Facilitator", admin: "Admin" } as const;

// Last step of setup or reset: the emailed link plus the new password.
// Creates the account on first use and signs the person in.
export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    const token = readSetup(typeof body?.token === "string" ? body.token : undefined);
    const password = typeof body?.password === "string" ? body.password : "";
    if (!token) return fail(400, "This link has expired or was already used. Start again to get a new one.");
    if (password.length < 8) return fail(400, "Use at least 8 characters.");
    if (password.length > 200) return fail(400, "That password is too long.");

    const { accounts, people } = await everyone();
    const isAdmin = token.role === "admin";
    if (isAdmin && !isStaffEmail(token.email)) return fail(403, "Admin accounts need a @taisi.ca email.");
    if (!isAdmin && !people.some((p) => p.role === token.role && p.id === token.person)) {
      return fail(404, "We couldn't find you on the roster any more. Contact the organizers.");
    }

    const existing = isAdmin
      ? accounts.find((a) => a.role === "admin" && a.email === token.email)
      : accounts.find((a) => a.role === token.role && a.personId === token.person);
    // The link was issued against the password hash at the time, so it only
    // works once and stops working if the account changed since.
    if ((existing ? fingerprint(existing.hash) : "") !== token.fp) {
      return fail(409, "This link was already used. Sign in, or start again to get a new link.");
    }
    if (!existing && accounts.some((a) => a.email === token.email)) {
      return fail(409, "That email already has an account. Sign in with it instead.");
    }

    const hash = await hashPassword(password);
    const now = new Date().toISOString();
    let accountId: string;
    if (existing) {
      await update(T.accounts, [{ id: existing.id, fields: { [F.accounts.passwordHash]: hash, [F.accounts.lastSignIn]: now } }]);
      accountId = existing.id;
    } else {
      const [row] = await create(
        T.accounts,
        [
          {
            [F.accounts.email]: token.email,
            [F.accounts.role]: ROLE_LABEL[token.role],
            ...(token.role === "fellow" && { [F.accounts.fellow]: [token.person] }),
            ...(token.role === "facilitator" && { [F.accounts.facilitator]: [token.person] }),
            [F.accounts.passwordHash]: hash,
            [F.accounts.lastSignIn]: now,
          },
        ],
        { typecast: true },
      );
      accountId = row.id;
    }
    await expire("accounts");
    return setSessionCookie(NextResponse.json({ ok: true }), accountId, hash);
  } catch (err) {
    console.error(err);
    return fail(500, "Something went wrong on our end. Try again in a minute.");
  }
}
