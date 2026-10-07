import { NextResponse } from "next/server";
import { PREVIEW_COOKIE, isAdminSignedIn, localDemo } from "@/lib/data";

// /preview/fellow and /preview/facilitator: a signed-in admin sees the portal as a
// stand-in fellow or facilitator, from the admin top bar. /preview/exit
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
  const as = new URL(request.url).searchParams.get("as") ?? "";
  const value = role === "facilitator" && /^rec[A-Za-z0-9]{14}$/.test(as) ? `facilitator:${as}` : role;
  response.cookies.set(PREVIEW_COOKIE, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
  return response;
}
