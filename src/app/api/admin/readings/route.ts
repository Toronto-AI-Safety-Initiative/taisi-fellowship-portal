import { NextResponse } from "next/server";
import { fail, int, link, text, withViewer } from "@/lib/api";
import { create, expire, isRecordId, remove, update } from "@/lib/airtable";
import { getContent } from "@/lib/data";
import { pageInfo } from "@/lib/metadata";
import { CURRICULA, F, T } from "@/lib/schema";

function readingFields(body: Record<string, unknown>) {
  const title = text(body.title, 300).trim();
  const url = link(body.url);
  if (!title) return "Give the reading a title.";
  if (url === null) return "That link doesn't look right. Paste the full https:// link.";
  return {
    [F.readings.title]: title,
    [F.readings.url]: url || null,
    // Typecast adds a new section name to the select the first time it's used.
    [F.readings.section]: text(body.section, 100).trim() || "Core",
    [F.readings.time]: text(body.time, 100).trim(),
    [F.readings.note]: text(body.note, 5000),
    [F.readings.tag]: text(body.tag, 40).trim(),
    [F.readings.partOf]: isRecordId(body.partOf) ? [body.partOf] : [],
    [F.readings.heading]: text(body.heading, 100).trim(),
    [F.readings.insteadOf]: isRecordId(body.insteadOf) ? [body.insteadOf] : [],
    [F.readings.tracks]: (Array.isArray(body.tracks) ? body.tracks : []).filter((t): t is string => CURRICULA.some((c) => c.track === t)),
  };
}

// Looking pages up can take a few seconds each.
export const maxDuration = 60;

// Adds readings from pasted links: one per line, each looked up for its
// title and reading time. A note and a "part of" apply when adding a single
// link. New readings go to the end of their section. The week is created if
// it's new. Nothing is published until an admin presses Publish.
export const POST = withViewer(
  async (_viewer, body) => {
    const number = int(body.week, 0, 6);
    if (number === null) return fail(400, "Unknown week.");
    const urls = [...new Set(text(body.links, 20000).split(/\s+/).map((l) => link(l)).filter((u): u is string => !!u))];
    if (!urls.length) return fail(400, "Paste at least one full https:// link.");
    if (urls.length > 30) return fail(400, "Add up to 30 links at a time.");
    const section = text(body.section, 100).trim() || "Core";
    const single = urls.length === 1;

    const content = await getContent();
    let weekId = content.weeks.find((w) => w.number === number)?.id;
    if (!weekId) {
      const [row] = await create(T.weeks, [{ [F.weeks.number]: number, [F.weeks.name]: `Week ${number}` }]);
      weekId = row.id;
    }
    const start = content.readings.filter((r) => r.week === number).length;

    // Look pages up a few at a time.
    const infos: Awaited<ReturnType<typeof pageInfo>>[] = [];
    for (let i = 0; i < urls.length; i += 5) infos.push(...(await Promise.all(urls.slice(i, i + 5).map(pageInfo))));

    const rows = await create(
      T.readings,
      urls.map((url, i) => ({
        [F.readings.title]: infos[i].title || new URL(url).hostname.replace(/^www\./, ""),
        [F.readings.url]: url,
        [F.readings.time]: infos[i].time,
        [F.readings.section]: section,
        [F.readings.note]: single ? text(body.note, 5000) : "",
        [F.readings.partOf]: single && isRecordId(body.partOf) ? [body.partOf] : [],
        [F.readings.week]: [weekId],
        [F.readings.order]: start + i + 1,
      })),
      { typecast: true },
    );
    await expire("content");
    return NextResponse.json({ added: rows.length, missing: infos.filter((x) => !x.title || !x.time).length });
  },
  { role: "admin" },
);

// Edits one reading, or with `order` (a list of ids) sets a week's order.
export const PATCH = withViewer(
  async (_viewer, body) => {
    const known = new Set((await getContent()).readings.map((r) => r.id));
    if (Array.isArray(body.order)) {
      const ids = body.order.filter((id): id is string => isRecordId(id) && known.has(id));
      await update(T.readings, ids.map((id, i) => ({ id, fields: { [F.readings.order]: i + 1 } })));
    } else {
      if (!isRecordId(body.id) || !known.has(body.id)) return fail(404, "That reading no longer exists.");
      const fields = readingFields(body);
      if (typeof fields === "string") return fail(400, fields);
      await update(T.readings, [{ id: body.id, fields }], { typecast: true });
    }
    await expire("content");
    return NextResponse.json({ ok: true });
  },
  { role: "admin" },
);

export const DELETE = withViewer(
  async (_viewer, body) => {
    if (!isRecordId(body.id) || !(await getContent()).readings.some((r) => r.id === body.id)) return fail(404, "That reading no longer exists.");
    await remove(T.readings, [body.id]);
    await expire("content");
    return NextResponse.json({ ok: true });
  },
  { role: "admin" },
);
