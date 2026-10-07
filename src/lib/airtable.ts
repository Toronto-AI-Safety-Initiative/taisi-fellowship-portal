import "server-only";
import { revalidateTag } from "next/cache";

// A thin client over the Airtable REST API. Records come back keyed by field
// ID. Reads can be cached in the Next data cache under tags, which writes then
// expire so the writer sees their change on the next read.

const BASE = process.env.AIRTABLE_BASE_ID || "app16GwTflH97nQy5";
const API = `https://api.airtable.com/v0/${BASE}`;

export type Fields = Record<string, unknown>;
export type AirRecord = { id: string; createdTime: string; fields: Fields };

type Cache = { revalidate: number; tags: readonly string[] } | "none";

function headers() {
  const pat = process.env.AIRTABLE_PAT;
  if (!pat) throw new Error("AIRTABLE_PAT is not set");
  return { Authorization: `Bearer ${pat}`, "Content-Type": "application/json" };
}

// Airtable allows 5 requests a second per base (shared with scripts and
// automations on it) and past that refuses everything for 30 seconds. A
// request that hits that waits it out, retrying, rather than failing the page.
async function send(path: string, init: RequestInit & { next?: { revalidate: number; tags: string[] } }) {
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

// Each page is cached on its own, so a cached first page can carry a
// "next page" token Airtable has since expired. When it's refused, the whole
// list is read again fresh.
export async function list(
  table: string,
  options: { fields?: string[]; filter?: string; cache: Cache },
): Promise<AirRecord[]> {
  try {
    return await listPages(table, options);
  } catch (err) {
    if (options.cache === "none" || !String(err).includes("LIST_RECORDS_ITERATOR_NOT_AVAILABLE")) throw err;
    return listPages(table, { ...options, cache: "none" });
  }
}

async function listPages(
  table: string,
  { fields, filter, cache }: { fields?: string[]; filter?: string; cache: Cache },
): Promise<AirRecord[]> {
  const records: AirRecord[] = [];
  let offset: string | undefined;
  do {
    const q = new URLSearchParams({ returnFieldsByFieldId: "true", pageSize: "100" });
    fields?.forEach((f) => q.append("fields[]", f));
    if (filter) q.set("filterByFormula", filter);
    if (offset) q.set("offset", offset);
    const page = await send(
      `${table}?${q}`,
      cache === "none" ? { cache: "no-store" } : { next: { revalidate: cache.revalidate, tags: [...cache.tags] } },
    );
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

export function expire(...tags: string[]) {
  for (const tag of tags) revalidateTag(tag, { expire: 0 });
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
