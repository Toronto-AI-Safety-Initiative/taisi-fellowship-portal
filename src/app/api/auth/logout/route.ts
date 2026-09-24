import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth";
import { PREVIEW_COOKIE } from "@/lib/data";

export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(SESSION_COOKIE);
  response.cookies.delete(PREVIEW_COOKIE);
  return response;
}
