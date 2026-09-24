import "server-only";
import type { NextResponse } from "next/server";
import { SESSION_COOKIE, SESSION_DAYS, signSession } from "./auth";

export function setSessionCookie(response: NextResponse, accountId: string, hash: string) {
  response.cookies.set(SESSION_COOKIE, signSession(accountId, hash), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
  return response;
}
