import "server-only";
import { NextResponse } from "next/server";
import type { Role } from "./auth";
import { getViewer, type Viewer } from "./data";

export const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

// Reads a JSON body. Requiring the JSON content type also keeps plain
// cross-site form posts out, on top of the SameSite cookie.
export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  if (!request.headers.get("content-type")?.includes("application/json")) return null;
  try {
    const body = await request.json();
    return body && typeof body === "object" && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

// Wraps a route that needs someone signed in. Errors are logged and turned
// into a plain message, so Airtable's responses never reach the browser.
export function withViewer(
  handler: (viewer: Viewer, body: Record<string, unknown>, request: Request) => Promise<Response>,
  { role }: { role?: Role | Role[] } = {},
) {
  return async (request: Request) => {
    try {
      const viewer = await getViewer();
      if (!viewer) return fail(401, "Your session has ended. Sign in again.");
      if (role && ![role].flat().includes(viewer.account.role)) return fail(403, "That isn't available on your account.");
      const body = request.method === "GET" ? {} : await readJson(request);
      if (!body) return fail(400, "Something was wrong with that request.");
      // Previews look real but save nothing.
      if (viewer.preview && request.method !== "GET") return NextResponse.json({ ok: true, preview: true });
      return await handler(viewer, body, request);
    } catch (err) {
      console.error(err);
      return fail(500, "That didn't save. Check your connection and try again.");
    }
  };
}

export const text = (value: unknown, max = 10000) => (typeof value === "string" ? value.slice(0, max) : "");
export const int = (value: unknown, min: number, max: number) =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max ? value : null;

// An http(s) link, or "" to clear. null means it wasn't a usable link.
export function link(value: unknown) {
  const v = text(value, 2000).trim();
  if (!v) return "";
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}
