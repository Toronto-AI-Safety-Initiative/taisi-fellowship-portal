import { NextResponse, after } from "next/server";
import { fail, readJson } from "@/lib/api";
import { expire, update } from "@/lib/airtable";
import { checkPassword, normalizeEmail, tooMany } from "@/lib/auth";
import { getAccounts } from "@/lib/data";
import { F, T } from "@/lib/schema";
import { setSessionCookie } from "@/lib/session";

const WRONG = "That email and password don't match. If you haven't set up your account yet, use the link below.";

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    const email = normalizeEmail(body?.email);
    const password = typeof body?.password === "string" ? body.password : "";
    if (!email || !password) return fail(400, "Enter your email and password.");
    if (tooMany(`login:${email}`, 10, 15 * 60e3)) return fail(429, "Too many attempts. Wait a few minutes and try again.");

    const match = async (fresh: boolean) => {
      const account = (await getAccounts(fresh)).find((a) => a.email === email);
      return account && (await checkPassword(password, account.hash)) ? account : null;
    };
    let account = await match(false);
    if (!account) {
      account = await match(true);
      if (!account) return fail(401, WRONG);
      // The cache was behind Airtable; refresh it for everyone else too.
      await expire("accounts");
    }

    after(() =>
      update(T.accounts, [{ id: account.id, fields: { [F.accounts.lastSignIn]: new Date().toISOString() } }]).catch(console.error),
    );
    return setSessionCookie(NextResponse.json({ ok: true }), account.id, account.hash);
  } catch (err) {
    console.error(err);
    return fail(500, "Something went wrong on our end. Try again in a minute.");
  }
}
