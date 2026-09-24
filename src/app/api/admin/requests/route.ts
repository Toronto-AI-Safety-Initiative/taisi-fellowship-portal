import { NextResponse } from "next/server";
import { fail, withViewer } from "@/lib/api";
import { isRecordId, update } from "@/lib/airtable";
import { everyone, sendSetupLink } from "@/lib/accounts";
import { EmailNotConfigured } from "@/lib/email";
import { F, T } from "@/lib/schema";

// Answers a sign-up request. Linking it to a fellow or facilitator emails
// that address a setup link for them; dismissing just clears it.
export const POST = withViewer(
  async (_viewer, body, request) => {
    if (!isRecordId(body.id) || typeof body.email !== "string") return fail(400, "Unknown request.");
    if (body.dismiss === true) {
      await update(T.signupRequests, [{ id: body.id, fields: { [F.signupRequests.status]: "Dismissed" } }], { typecast: true });
      return NextResponse.json({ ok: true });
    }

    const { accounts, people } = await everyone();
    const person = people.find((p) => p.id === body.person);
    if (!person) return fail(404, "Pick who this is.");
    const email = body.email.trim().toLowerCase();
    const owner = accounts.find((a) => a.role === person.role && a.personId === person.id);
    if (owner) return fail(409, `${person.name} already has an account, under ${owner.email}.`);
    if (accounts.some((a) => a.email === email)) return fail(409, `${email} already has an account.`);

    try {
      await sendSetupLink(request, { email, role: person.role, personId: person.id, name: person.name, currentHash: "" });
    } catch (err) {
      if (err instanceof EmailNotConfigured) return fail(503, "Emails aren't set up on this site, so the link couldn't be sent.");
      throw err;
    }
    await update(
      T.signupRequests,
      [
        {
          id: body.id,
          fields: {
            [F.signupRequests.status]: "Linked",
            [person.role === "fellow" ? F.signupRequests.fellow : F.signupRequests.facilitator]: [person.id],
          },
        },
      ],
      { typecast: true },
    );
    return NextResponse.json({ ok: true });
  },
  { role: "admin" },
);
