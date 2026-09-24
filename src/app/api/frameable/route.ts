import { NextResponse } from "next/server";
import { fail, withViewer } from "@/lib/api";
import { getContent } from "@/lib/data";

// For the beta "open here" reader: can this reading's page be shown inside
// the portal? Many sites forbid it (X-Frame-Options or a CSP frame-ancestors
// rule), and the reader then offers a new tab instead. Only links that are
// readings in the portal are checked, so this can't be used to fetch
// arbitrary URLs.

const answers = new Map<string, { ok: boolean; at: number }>();

function embeddable(url: string) {
  const u = new URL(url);
  // YouTube pages refuse framing, but the embed player is made for it.
  if (/(^|\.)youtube\.com$/.test(u.hostname)) {
    const list = u.searchParams.get("list");
    const v = u.searchParams.get("v");
    if (v) return `https://www.youtube.com/embed/${encodeURIComponent(v)}${list ? `?list=${encodeURIComponent(list)}` : ""}`;
    if (list) return `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(list)}`;
  }
  if (u.hostname === "youtu.be") return `https://www.youtube.com/embed/${encodeURIComponent(u.pathname.slice(1))}`;
  return null;
}

async function allowsFraming(url: string) {
  const cached = answers.get(url);
  if (cached && Date.now() - cached.at < 6 * 3600e3) return cached.ok;
  let ok = false;
  try {
    const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(6000), headers: { "User-Agent": "Mozilla/5.0 (TAISI portal link check)" } });
    const xfo = (res.headers.get("x-frame-options") || "").toLowerCase();
    const csp = (res.headers.get("content-security-policy") || "").toLowerCase();
    const ancestors = /frame-ancestors([^;]*)/.exec(csp)?.[1].trim() ?? "";
    ok = res.ok && !xfo && (!ancestors || ancestors.split(/\s+/).includes("*"));
    res.body?.cancel().catch(() => {});
  } catch {
    ok = false;
  }
  answers.set(url, { ok, at: Date.now() });
  return ok;
}

export const GET = withViewer(async (_viewer, _body, request) => {
  const id = new URL(request.url).searchParams.get("reading");
  const reading = (await getContent()).readings.find((r) => r.id === id);
  if (!reading?.url) return fail(404, "Unknown reading.");
  const embed = embeddable(reading.url);
  if (embed) return NextResponse.json({ src: embed });
  // An http:// page can't be shown inside the https portal, so try its
  // https address instead.
  const url = reading.url.replace(/^http:\/\//i, "https://");
  return NextResponse.json({ src: (await allowsFraming(url)) ? url : null });
});
