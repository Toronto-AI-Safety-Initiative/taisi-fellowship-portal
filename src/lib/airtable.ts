import "server-only";
import { createHash } from "node:crypto";
import { getCache, waitUntil } from "@vercel/functions";

// A thin client over the Airtable REST API. Records come back keyed by field
// ID.
//
// Shared reads (the roster, content, settings and so on) go through a cache
// everyone reads from: Vercel's Runtime Cache, shared by every instance in a
// region, or memory when running locally. A read older than a minute is gone,
// so whoever loads a page next reads Airtable and puts the result back for
// everyone else. Writes expire the tags they touch, and the Reload button
// expires them all (`CACHE_TAGS`).

const BASE = process.env.AIRTABLE_BASE_ID || "app16GwTflH97nQy5";
const API = `https://api.airtable.com/v0/${BASE}`;

export type Fields = Record<string, unknown>;
export type AirRecord = { id: string; createdTime: string; fields: Fields };

type Cache = { tags: readonly string[] } | "none";

const TTL = 60;
export const CACHE_TAGS = ["roster", "accounts", "content", "settings", "reminders", "reports", "visits", "memos", "session-feedback", "requests", "schedule", "final-survey"];
const shared = () =>
  process.env.VERCEL ? getCache({ namespace: "airtable", keyHashFunction: (key) => createHash("sha256").update(key).digest("hex") }) : localCache();

// Off Vercel, one in-memory cache for the whole server. The package's own
// fallback is per bundle, so a route's writes wouldn't reach the pages.
type Entry = { value: unknown; until: number; tags: string[] };
function localCache() {
  const store: Map<string, Entry> = ((globalThis as { __portalCache?: Map<string, Entry> }).__portalCache ??= new Map());
  return {
    get: async (key: string) => {
      const e = store.get(key);
      return e && e.until > Date.now() ? e.value : null;
    },
    set: async (key: string, value: unknown, { ttl = TTL, tags = [] }: { ttl?: number; tags?: string[]; name?: string } = {}) => {
      store.set(key, { value, until: Date.now() + ttl * 1000, tags });
    },
    expireTag: async (tag: string | string[]) => {
      const tags = [tag].flat();
      for (const [key, e] of store) if (e.tags.some((t) => tags.includes(t))) store.delete(key);
    },
  };
}


function headers() {
  const pat = process.env.AIRTABLE_PAT;
  if (!pat) throw new Error("AIRTABLE_PAT is not set");
  return { Authorization: `Bearer ${pat}`, "Content-Type": "application/json" };
}

// Airtable allows 5 requests a second per base (shared with scripts and
// automations on it) and past that refuses everything for 30 seconds. A
// request that hits that waits it out, retrying, rather than failing the page.
async function send(path: string, init: RequestInit) {
  let res = await fetch(`${API}/${path}`, { ...init, headers: headers() });
  for (let wait = 1000; res.status === 429 && wait <= 16000; wait *= 2) {
    await new Promise((r) => setTimeout(r, wait));
    res = await fetch(`${API}/${path}`, { ...init, headers: headers() });
  }
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Airtable ${init.method || "GET"} ${path.split("?")[0]} failed (${res.status}): ${body}`);
  }
  return res.json();
}

// Every page of a table, read in one go so page tokens are always fresh, and
// cached whole under `cache.tags` unless it's "none".
export async function list(table: string, { fields, filter, cache }: { fields?: string[]; filter?: string; cache: Cache }): Promise<AirRecord[]> {
  if (cache === "none") return listPages(table, fields, filter);
  const key = `${API}/${table}?${JSON.stringify([fields ?? [], filter ?? ""])}`;
  const hit = await shared()
    .get(key)
    .catch(() => null);
  if (Array.isArray(hit)) return hit as AirRecord[];
  const records = await listPages(table, fields, filter);
  await shared()
    .set(key, records, { ttl: TTL, tags: [...cache.tags], name: table })
    .catch((err) => console.error("cache set", err));
  return records;
}

async function listPages(table: string, fields?: string[], filter?: string): Promise<AirRecord[]> {
  const records: AirRecord[] = [];
  let offset: string | undefined;
  do {
    const q = new URLSearchParams({ returnFieldsByFieldId: "true", pageSize: "100" });
    fields?.forEach((f) => q.append("fields[]", f));
    if (filter) q.set("filterByFormula", filter);
    if (offset) q.set("offset", offset);
    const page = await send(`${table}?${q}`, { cache: "no-store" });
    records.push(...page.records);
    offset = page.offset;
  } while (offset);
  return records;
}

// Writes go out in batches of ten, the most Airtable takes per request.
async function batched<T>(items: T[], run: (chunk: T[]) => Promise<AirRecord[]>) {
  const out: AirRecord[] = [];
  for (let i = 0; i < items.length; i += 10) out.push(...(await run(items.slice(i, i + 10))));
  return out;
}

const body = (value: unknown) => JSON.stringify(value);

export function create(table: string, records: Fields[], { typecast = false } = {}) {
  return batched(records, async (chunk) => {
    const res = await send(`${table}?returnFieldsByFieldId=true`, {
      method: "POST",
      body: body({ records: chunk.map((fields) => ({ fields })), typecast, returnFieldsByFieldId: true }),
    });
    return res.records;
  });
}

export function update(table: string, records: { id: string; fields: Fields }[], { typecast = false } = {}) {
  return batched(records, async (chunk) => {
    const res = await send(table, { method: "PATCH", body: body({ records: chunk, typecast, returnFieldsByFieldId: true }) });
    return res.records;
  });
}

// Creates or updates by the value of one field, the portal's "Key" columns.
export function upsert(table: string, mergeOn: string, records: Fields[]) {
  return batched(records, async (chunk) => {
    const res = await send(table, {
      method: "PATCH",
      body: body({
        performUpsert: { fieldsToMergeOn: [mergeOn] },
        records: chunk.map((fields) => ({ fields })),
        returnFieldsByFieldId: true,
      }),
    });
    return res.records;
  });
}

export async function remove(table: string, ids: string[]) {
  for (let i = 0; i < ids.length; i += 10) {
    const q = new URLSearchParams();
    ids.slice(i, i + 10).forEach((id) => q.append("records[]", id));
    await send(`${table}?${q}`, { method: "DELETE" });
  }
}

// Drops the cached reads under these tags, after a write.
export async function expire(...tags: string[]) {
  const done = shared()
    .expireTag(tags)
    .catch((err) => console.error("cache expire", err));
  waitUntil(done);
  await done;
}

// For string literals inside filterByFormula.
export function formulaString(value: string) {
  return `'${value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
}

export const isRecordId = (value: unknown): value is string => typeof value === "string" && /^rec[A-Za-z0-9]{14}$/.test(value);

// Field value helpers. Airtable omits empty fields entirely.
export const str = (v: unknown) => (typeof v === "string" ? v : "");
export const num = (v: unknown) => (typeof v === "number" ? v : null);
export const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
export const choice = (v: unknown) => (typeof v === "string" ? v : v && typeof v === "object" && "name" in v ? String(v.name) : "");
