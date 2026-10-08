import { NextResponse } from "next/server";
import { fail, withViewer } from "@/lib/api";
import { expire, list, update } from "@/lib/airtable";
import { F, T } from "@/lib/schema";

// A fellow ticking a to-do off by hand, or unticking it: kept in "Ticked
// to-dos" on their Fellows row, one key per line. Read fresh before writing
// so two quick ticks don't undo each other.
export const POST = withViewer(
  async (viewer, body) => {
    const id = typeof body.id === "string" ? body.id : "";
    if (!/^[a-z0-9-]{1,40}$/.test(id)) return fail(400, "Unknown to-do.");
    const fellowId = viewer.person?.id;
    if (!fellowId) return fail(400, "You aren't linked to a fellow.");
    const [row] = await list(T.fellows, { fields: [F.fellows.ticked], filter: `RECORD_ID() = '${fellowId}'`, cache: "none" });
    const current = String(row?.fields[F.fellows.ticked] ?? "")
      .split("\n")
      .map((t) => t.trim())
      .filter(Boolean);
    const next = body.ticked ? [...new Set([...current, id])] : current.filter((t) => t !== id);
    await update(T.fellows, [{ id: fellowId, fields: { [F.fellows.ticked]: next.join("\n") } }]);
    await expire("roster");
    return NextResponse.json({ ok: true });
  },
  { role: "fellow" },
);
