import "server-only";

// Looks up a reading's title and a reading time from its page, for adding
// readings by pasting links. Also returns a text excerpt for the AI check.

export type PageInfo = { title: string; time: string; words: number; excerpt: string };

const WPM = 230;

export function formatMinutes(minutes: number) {
  const m = minutes < 10 ? Math.max(1, Math.round(minutes)) : Math.round(minutes / 5) * 5;
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} hr ${rest} min` : `${h} hr`;
}

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;|&#x27;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, " ")
    .trim();

const meta = (html: string, key: string) =>
  new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*content=["']([^"']*)["']`, "i").exec(html)?.[1] ??
  new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${key}["']`, "i").exec(html)?.[1];

// Plain text of the part of the page most likely to be the reading.
function bodyText(html: string) {
  const cleaned = html.replace(/<(script|style|noscript|svg|nav|header|footer|aside|form)[\s\S]*?<\/\1>/gi, " ");
  const main = /<article[\s\S]*?<\/article>/i.exec(cleaned)?.[0] ?? /<main[\s\S]*?<\/main>/i.exec(cleaned)?.[0] ?? cleaned;
  return decode(main.replace(/<[^>]+>/g, " "));
}

// Only public web addresses: the admin types these, but the server fetches
// them, so internal addresses are refused.
function allowed(url: URL) {
  if (!["http:", "https:"].includes(url.protocol)) return false;
  const h = url.hostname;
  return !(/^(localhost|0\.0\.0\.0|\[?::1\]?)$/i.test(h) || /^(127|10|169\.254|192\.168)\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) || h.endsWith(".internal") || h.endsWith(".local"));
}

export async function pageInfo(raw: string): Promise<PageInfo> {
  const empty = { title: "", time: "", words: 0, excerpt: "" };
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return empty;
  }
  if (!allowed(url)) return empty;

  let res: Response;
  try {
    res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(10000),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; TAISI portal)", "Accept-Language": "en" },
    });
  } catch {
    return empty;
  }
  if (!res.ok) return empty;

  const type = res.headers.get("content-type") ?? "";
  if (type.includes("pdf")) {
    res.body?.cancel().catch(() => {});
    const name = decodeURIComponent(url.pathname.split("/").pop() ?? "").replace(/\.pdf$/i, "").replace(/[-_]+/g, " ");
    return { ...empty, title: name };
  }
  const html = (await res.text()).slice(0, 3_000_000);
  const title = decode(meta(html, "og:title") ?? /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "");

  // YouTube: the video's length, not a reading estimate.
  const seconds = /"lengthSeconds":"(\d+)"/.exec(html)?.[1];
  if (/(^|\.)youtube\.com$|^youtu\.be$/.test(url.hostname) && seconds) {
    return { title: title.replace(/ - YouTube$/, ""), time: formatMinutes(Number(seconds) / 60), words: 0, excerpt: decode(meta(html, "og:description") ?? "").slice(0, 1500) };
  }

  const text = bodyText(html);
  const words = text.split(" ").filter((w) => /[a-z]/i.test(w)).length;
  return { title, time: words > 150 ? formatMinutes(words / WPM) : "", words, excerpt: text.slice(0, 2500) };
}
