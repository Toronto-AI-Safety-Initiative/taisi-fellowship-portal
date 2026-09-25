import { NextResponse } from "next/server";
import { fail, readJson, text } from "@/lib/api";
import { create } from "@/lib/airtable";
import { looksLikeEmail, normalizeEmail, tooMany } from "@/lib/auth";
import { getRoster } from "@/lib/data";
import { CONFIRM, F, T } from "@/lib/schema";

// The public confirmation form. No account needed, so it only ever adds a
// row to the Confirmation Form table. The fellow is linked by email, or by
// a name matching exactly one of them; otherwise an admin matches it by hand.
export async function POST(request: Request) {
  try {
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
    if (tooMany(`confirm:${ip}`, 10, 60 * 60e3))
      return fail(429, "Too many tries. Wait a little and try again.");
    const body = await readJson(request);
    const name = text(body?.name, 200).trim();
    const discord = text(body?.discord, 100).trim();
    const email = normalizeEmail(body?.email);
    const pick = <T extends readonly string[]>(choices: T, value: unknown) =>
      choices.find((c) => c === value);
    // Survey answers, 1 to 7, one per item; a conditional item left
    // unasked is stored empty.
    const raw = Array.isArray(body?.survey) ? body.survey : [];
    const survey = CONFIRM.survey.map((item, i) => {
      const v = raw[i];
      const ok =
        typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 7;
      return ok ? v : null;
    });
    const asked = CONFIRM.survey.map(
      (item) =>
        !("askIf" in item) ||
        (survey[item.askIf.item] ?? 0) >= item.askIf.atLeast,
    );
    const mixer = pick(CONFIRM.mixer.choices, body?.mixer);
    const excitement =
      typeof body?.excitement === "number" &&
      Number.isInteger(body.excitement) &&
      body.excitement >= 1 &&
      body.excitement <= 10
        ? body.excitement
        : null;
    const anythingElse = text(body?.anythingElse, 5000).trim();
    if (!name) return fail(400, "Enter your preferred name.");
    if (!looksLikeEmail(email))
      return fail(400, "Enter a valid email address.");
    if (!discord) return fail(400, "Enter your Discord ID.");
    if (body?.attend !== true || body?.readings !== true)
      return fail(400, "Confirm both commitments.");
    const required = (i: number) =>
      asked[i] && !("optional" in CONFIRM.survey[i]);
    if (survey.some((v, i) => required(i) && v === null))
      return fail(400, "Answer every required question.");

    // Linked by email (any email on their record or application), or failing
    // that by an exact name.
    const key = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
    const { fellows } = await getRoster();
    const byEmail = fellows.filter((f) => f.emails.includes(email));
    const matches = byEmail.length
      ? byEmail
      : fellows.filter((f) => key(f.name) === key(name));
    await create(
      T.confirmations,
      [
        {
          [F.confirmations.name]: name,
          [F.confirmations.discord]: discord,
          [F.confirmations.email]: email,
          [F.confirmations.attend]: true,
          [F.confirmations.readings]: true,
          ...Object.fromEntries(
            F.confirmations.survey.map((field, i) => [
              field,
              asked[i] ? survey[i] : null,
            ]),
          ),
          [F.confirmations.mixer]: mixer ?? null,
          [F.confirmations.excitement]: excitement,
          [F.confirmations.anythingElse]: anythingElse,
          ...(matches.length === 1 && {
            [F.confirmations.fellow]: [matches[0].id],
          }),
        },
      ],
      { typecast: true },
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return fail(500, "That didn't go through. Try again in a minute.");
  }
}
