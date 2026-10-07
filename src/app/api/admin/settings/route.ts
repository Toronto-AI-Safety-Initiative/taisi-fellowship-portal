import { NextResponse } from "next/server";
import { fail, link, withViewer } from "@/lib/api";
import { expire, upsert } from "@/lib/airtable";
import { F, SETTINGS, T } from "@/lib/schema";

// Sets the link behind one of the portal's buttons. Empty clears it.
export const PUT = withViewer(
  async (_viewer, body) => {
    const setting = SETTINGS.find((s) => s.name === body.name);
    if (!setting) return fail(400, "Unknown setting.");
    const url = link(body.url);
    if (url === null) return fail(400, "That link doesn't look right. Paste the full https:// link.");
    await upsert(T.settings, F.settings.name, [{ [F.settings.name]: setting.name, [F.settings.url]: url || null }]);
    await expire("settings");
    return NextResponse.json({ ok: true, url });
  },
  { role: "admin" },
);
