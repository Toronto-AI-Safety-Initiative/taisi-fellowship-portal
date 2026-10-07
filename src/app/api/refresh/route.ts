import { NextResponse } from "next/server";
import { fail, withViewer } from "@/lib/api";
import { CACHE_TAGS, expire } from "@/lib/airtable";
import { tooMany } from "@/lib/auth";

// The Reload button: drops every cached read, so the page that reloads next
// reads Airtable fresh (and puts it back for everyone). A GET, so it also
// works in previews, where withViewer turns writes away; it changes no data.
export const GET = withViewer(async (viewer) => {
  if (tooMany(`refresh:${viewer.account.id}`, 6, 60_000)) return fail(429, "Reloaded a lot just now. Try again in a minute.");
  await expire(...CACHE_TAGS);
  return NextResponse.json({ ok: true });
});
