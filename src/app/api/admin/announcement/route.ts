import { NextResponse } from "next/server";
import { fail, link, text, withViewer } from "@/lib/api";
import { expire, upsert } from "@/lib/airtable";
import { ANNOUNCEMENT_SETTING } from "@/lib/data";
import { F, T } from "@/lib/schema";

// Sets the announcement banner's text and link. Empty text takes the banner
// down.
export const PUT = withViewer(
  async (_viewer, body) => {
    const message = text(body.text, 400).trim();
    const url = link(body.url);
    if (url === null) return fail(400, "That link doesn't look right. Paste the full https:// link.");
    await upsert(T.settings, F.settings.name, [{ [F.settings.name]: ANNOUNCEMENT_SETTING, [F.settings.data]: message || null, [F.settings.url]: url || null }]);
    await expire("settings");
    return NextResponse.json({ ok: true });
  },
  { role: "admin" },
);
