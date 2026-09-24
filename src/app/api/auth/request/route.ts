import { NextResponse } from "next/server";
import { fail, readJson, text } from "@/lib/api";
import { create, formulaString, list, update } from "@/lib/airtable";
import { looksLikeEmail, normalizeEmail, tooMany } from "@/lib/auth";
import { F, T } from "@/lib/schema";

// Someone whose email isn't on any application asks to be let in. The
// request waits on the admin People tab, where an admin says who they are
// and the portal emails them a setup link.
export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    const email = normalizeEmail(body?.email);
    const name = text(body?.name, 200).trim();
    if (!looksLikeEmail(email)) return fail(400, "Enter a valid email address.");
    if (!name) return fail(400, "Enter your name so we can find your application.");
    if (tooMany(`request:${email}`, 3, 60 * 60e3)) return fail(429, "We already have your request. We'll email you soon.");

    const [waiting] = await list(T.signupRequests, {
      fields: [F.signupRequests.email],
      filter: `AND(LOWER({Email}) = ${formulaString(email)}, {Status} = 'Waiting')`,
      cache: "none",
    });
    if (waiting) await update(T.signupRequests, [{ id: waiting.id, fields: { [F.signupRequests.name]: name } }]);
    else await create(T.signupRequests, [{ [F.signupRequests.email]: email, [F.signupRequests.name]: name, [F.signupRequests.status]: "Waiting" }], { typecast: true });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return fail(500, "Something went wrong on our end. Try again in a minute.");
  }
}
