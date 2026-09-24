import { NextResponse } from "next/server";
import { fail, int, link, text, withViewer } from "@/lib/api";
import { create, expire, isRecordId, remove, update } from "@/lib/airtable";
import { getContent } from "@/lib/data";
import { F, T } from "@/lib/schema";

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
    [F.readings.partOf]: isRecordId(body.partOf) ? [body.partOf] : [],
  };
}

// Adds a reading to the end of a week, creating the week if it's new.
export const POST = withViewer(
  async (_viewer, body) => {
    const number = int(body.week, 0, 6);
    if (number === null) return fail(400, "Unknown week.");
    const fields = readingFields(body);
    if (typeof fields === "string") return fail(400, fields);

    const content = await getContent();
    let weekId = content.weeks.find((w) => w.number === number)?.id;
    if (!weekId) {
      const [row] = await create(T.weeks, [{ [F.weeks.number]: number, [F.weeks.name]: `Week ${number}` }]);
      weekId = row.id;
    }
    const order = content.readings.filter((r) => r.week === number).length + 1;
    await create(T.readings, [{ ...fields, [F.readings.week]: [weekId], [F.readings.order]: order }], { typecast: true });
    expire("content");
    return NextResponse.json({ ok: true });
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
    expire("content");
    return NextResponse.json({ ok: true });
  },
  { role: "admin" },
);

export const DELETE = withViewer(
  async (_viewer, body) => {
    if (!isRecordId(body.id) || !(await getContent()).readings.some((r) => r.id === body.id)) return fail(404, "That reading no longer exists.");
    await remove(T.readings, [body.id]);
    expire("content");
    return NextResponse.json({ ok: true });
  },
  { role: "admin" },
);
