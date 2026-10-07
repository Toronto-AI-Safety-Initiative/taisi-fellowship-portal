import { NextResponse } from "next/server";
import { fail, withViewer } from "@/lib/api";
import { expire, isRecordId, update } from "@/lib/airtable";
import { getInbox } from "@/lib/data";
import { F, T } from "@/lib/schema";

// Marks one reminder done for the signed-in person. Done reminders are kept
// as a list of ids on their Portal Accounts row, which only they write to.
export const POST = withViewer(async (viewer, body) => {
  if (!isRecordId(body.id) || !(await getInbox(viewer)).some((r) => r.id === body.id)) return fail(404, "That reminder is gone.");
  // Demo sign-ins have no account row to write to.
  if (viewer.account.id !== "demo") {
    const dismissed = [...viewer.account.dismissed, body.id].join(" ");
    await update(T.accounts, [{ id: viewer.account.id, fields: { [F.accounts.dismissed]: dismissed } }]);
    await expire("accounts");
  }
  return NextResponse.json({ ok: true });
});
