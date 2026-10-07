import { createPublicKey, verify } from "node:crypto";
import { NextResponse, after } from "next/server";
import { create, expire, update } from "@/lib/airtable";
import { normalizeEmail } from "@/lib/auth";
import { everyone } from "@/lib/accounts";
import { F, T, isStaffEmail } from "@/lib/schema";
import { setSessionCookie } from "@/lib/session";

// Sign-in from admin.taisi.ca. That app checks the person may open the F26
// admin view, then redirects here with a 60-second Ed25519-signed token for
// this audience. We check it against ADMIN_SSO_PUBLIC_KEY (the PEM from
// https://admin.taisi.ca/api/sso/public-key), then sign the person in to
// their Admin account, creating one without a password if they don't have one.
// Password sign-in is unchanged.

const seen = new Map<string, number>(); // token ids already used, per instance

function readToken(token: string) {
  const pem = process.env.ADMIN_SSO_PUBLIC_KEY?.replace(/\\n/g, "\n");
  if (!pem) return null;
  const [h, p, s] = token.split(".");
  if (!h || !p || !s) return null;
  try {
    const header = JSON.parse(Buffer.from(h, "base64url").toString());
    if (header.alg !== "EdDSA") return null;
    const ok = verify(null, Buffer.from(`${h}.${p}`), createPublicKey(pem), Buffer.from(s, "base64url"));
    if (!ok) return null;
    const claims = JSON.parse(Buffer.from(p, "base64url").toString());
    const now = Math.floor(Date.now() / 1000);
    if (claims.iss !== "admin.taisi.ca" || claims.aud !== "fellowship.taisi.ca" || claims.purpose !== "sso") return null;
    if (typeof claims.exp !== "number" || claims.exp < now || typeof claims.jti !== "string") return null;
    for (const [id, exp] of seen) if (exp < now) seen.delete(id);
    if (seen.has(claims.jti)) return null;
    seen.set(claims.jti, claims.exp);
    return { email: normalizeEmail(claims.email), name: typeof claims.name === "string" ? claims.name : "" };
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const back = (msg: string) => NextResponse.redirect(new URL(`/login?sso=${encodeURIComponent(msg)}`, url));
  const claims = readToken(url.searchParams.get("token") ?? "");
  if (!claims) return back("That sign-in link didn't work. Open the portal from admin.taisi.ca again.");
  if (!isStaffEmail(claims.email)) return back("Admin sign-in needs a @taisi.ca email.");

  try {
    const { accounts } = await everyone();
    let account = accounts.find((a) => a.role === "admin" && a.email === claims.email);
    if (!account && accounts.some((a) => a.email === claims.email)) {
      return back("That email already has a non-admin account here. Ask an organizer to change it to Admin.");
    }
    const now = new Date().toISOString();
    if (!account) {
      const [row] = await create(
        T.accounts,
        [{ [F.accounts.email]: claims.email, [F.accounts.role]: "Admin", [F.accounts.lastSignIn]: now }],
        { typecast: true },
      );
      await expire("accounts");
      account = { id: row.id, email: claims.email, role: "admin", personId: "", hash: "", dismissed: [] };
    } else {
      const id = account.id;
      after(() => update(T.accounts, [{ id, fields: { [F.accounts.lastSignIn]: now } }]).catch(console.error));
    }
    return setSessionCookie(NextResponse.redirect(new URL("/admin", url)), account.id, account.hash);
  } catch (err) {
    console.error(err);
    return back("Something went wrong on our end. Try again in a minute.");
  }
}
