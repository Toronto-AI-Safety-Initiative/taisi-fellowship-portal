import { NextResponse } from "next/server";
import { fail, int, text, withViewer } from "@/lib/api";
import { upsert } from "@/lib/airtable";
import { noteKey } from "@/lib/data";
import { F, T } from "@/lib/schema";

// Saves the signed-in person's private notes for a week, or a facilitator's
// own edited copy of the week's guide. Either can be sent on its own.
export const PUT = withViewer(async (viewer, body) => {
  const role = viewer.account.role;
  if (role === "admin") return fail(403, "Admins don't have notes.");
  const week = int(body.week, 0, 6);
  if (week === null) return fail(400, "Unknown week.");
  const hasNotes = typeof body.notes === "string";
  const hasGuide = role === "facilitator" && typeof body.guide === "string";
  if (!hasNotes && !hasGuide) return fail(400, "Nothing to save.");
  const person = viewer.person;
  await upsert(T.notes, F.notes.key, [
    {
      [F.notes.key]: noteKey(person.id, week),
      [F.notes.name]: `Week ${week} · ${person.name}`,
      [role === "fellow" ? F.notes.fellow : F.notes.facilitator]: [person.id],
      [F.notes.week]: week,
      ...(hasNotes && { [F.notes.notes]: text(body.notes, 100000) }),
      ...(hasGuide && { [F.notes.personalGuide]: text(body.guide as string, 100000) }),
    },
  ]);
  return NextResponse.json({ ok: true });
});
