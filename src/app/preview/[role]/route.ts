import { NextResponse } from "next/server";
import { PREVIEW_COOKIE, getRoster, isAdminSignedIn, localDemo } from "@/lib/data";

// The facilitator last previewed, so "Preview as a facilitator" opens on them.
const LAST_COOKIE = "taisi_portal_preview_last";
const RECORD = /^rec[A-Za-z0-9]{14}$/;

// /preview/fellow and /preview/facilitator: a signed-in admin sees the portal as a
// stand-in fellow or as a real facilitator (any of them, picked in the
// preview's top bar), from the admin top bar. /preview/exit
// goes back. On a local dev server with PORTAL_DEMO=1 these work without
// signing in, and /preview/admin opens the admin view.
export async function GET(request: Request, { params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  const allowed = localDemo() || (await isAdminSignedIn());
  if (role === "exit") {
    const response = NextResponse.redirect(new URL(allowed ? "/admin" : "/login", request.url));
    response.cookies.delete(PREVIEW_COOKIE);
    return response;
  }
  const roles = localDemo() ? ["fellow", "facilitator", "admin"] : ["fellow", "facilitator"];
  if (!allowed || !roles.includes(role)) return new NextResponse("Not found", { status: 404 });
  const response = NextResponse.redirect(new URL("/", request.url));
  // `?as=` previews a particular facilitator: their cohorts, as they see them.
  // Without it, the facilitator last previewed, else the first one with a
  // cohort; the stand-in only if there are no facilitators at all.
  let as = new URL(request.url).searchParams.get("as") ?? "";
  if (role === "facilitator" && !RECORD.test(as)) {
    const roster = await getRoster();
    const last = request.headers.get("cookie")?.match(new RegExp(`${LAST_COOKIE}=([^;]+)`))?.[1] ?? "";
    as = roster.facilitators.some((f) => f.id === last) ? last : (roster.facilitators.find((f) => f.cohortIds.length)?.id ?? "");
  }
  const value = role === "facilitator" && RECORD.test(as) ? `facilitator:${as}` : role;
  if (value.startsWith("facilitator:")) {
    response.cookies.set(LAST_COOKIE, as, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 365 * 24 * 3600 });
  }
  response.cookies.set(PREVIEW_COOKIE, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
  return response;
}
