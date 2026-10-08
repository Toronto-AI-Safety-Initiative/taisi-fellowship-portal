import "server-only";
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

// Passwords are hashed with scrypt. Sessions and email links are small JSON
// payloads signed with SESSION_SECRET, so nothing about a session is stored
// server side: signing out clears the cookie, and a password change ends
// every other session because each one carries a fingerprint of the hash it
// was signed in with.

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 64);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function checkPassword(password: string, stored: string) {
  const [scheme, salt, key] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !key) return false;
  const expected = Buffer.from(key, "base64");
  const actual = await scryptAsync(password, Buffer.from(salt, "base64"), expected.length);
  return timingSafeEqual(actual, expected);
}

// Short, non-reversible marker of the current password hash. Empty when the
// account has no password yet.
export const fingerprint = (hash: string) => (hash ? createHash("sha256").update(hash).digest("base64url").slice(0, 16) : "");

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error("SESSION_SECRET must be set to a long random string");
  return s;
}

function sign(payload: object) {
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const mac = createHmac("sha256", secret()).update(data).digest("base64url");
  return `${data}.${mac}`;
}

function unsign<T extends { exp: number }>(token: string | undefined, purpose: string): T | null {
  if (!token) return null;
  const [data, mac] = token.split(".");
  if (!data || !mac) return null;
  const expected = createHmac("sha256", secret()).update(data).digest();
  const given = Buffer.from(mac, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(data, "base64url").toString());
    if (payload.purpose !== purpose || typeof payload.exp !== "number" || payload.exp < Date.now()) return null;
    return payload as T;
  } catch {
    return null;
  }
}

export type Role = "fellow" | "facilitator" | "admin";

// Session cookie.
export const SESSION_COOKIE = "taisi_portal";
export const SESSION_DAYS = 120;
export type Session = { account: string; fp: string; exp: number };

export const signSession = (account: string, hash: string) =>
  sign({ purpose: "session", account, fp: fingerprint(hash), exp: Date.now() + SESSION_DAYS * 864e5 });
export const readSession = (token: string | undefined) => unsign<Session>(token, "session");

// Emailed link to set a password. `fp` is the account's fingerprint when the
// link was sent, so the link stops working once it has been used. `person`
// is the Fellows or Facilitators record, and empty for admins.
export type SetupToken = { email: string; role: Role; person: string; fp: string; exp: number };

export const signSetup = (t: Omit<SetupToken, "exp">) => sign({ purpose: "setup", ...t, exp: Date.now() + 2 * 3600e3 });
export const readSetup = (token: string | undefined) => unsign<SetupToken>(token, "setup");

export const normalizeEmail = (email: unknown) => (typeof email === "string" ? email.trim().toLowerCase() : "");
export const looksLikeEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;

// "jane.doe@mail.utoronto.ca" -> "ja•••@mail.utoronto.ca"
export function maskEmail(email: string) {
  const [user, domain] = email.split("@");
  if (!domain) return "";
  return `${user.slice(0, Math.min(2, user.length))}•••@${domain}`;
}

// Best-effort brake on repeated attempts. It lives in the memory of one
// server instance, so it slows guessing down rather than guaranteeing a cap.
const attempts = new Map<string, number[]>();
export function tooMany(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const recent = (attempts.get(key) || []).filter((t) => now - t < windowMs);
  recent.push(now);
  attempts.set(key, recent);
  if (attempts.size > 5000) attempts.clear();
  return recent.length > limit;
}

// Lets whoever sent a feedback form change their answers later: the row it
// wrote, and the account that wrote it. Kept in their browser with the draft.
export type EditToken = { table: string; record: string; account: string; exp: number };
export const signEdit = (t: Omit<EditToken, "exp">) => sign({ purpose: "edit", ...t, exp: Date.now() + 120 * 864e5 });
export const readEdit = (token: unknown) => (typeof token === "string" ? unsign<EditToken>(token, "edit") : null);

// The private link to every curriculum with its facilitator guides
// (/guides/<key>). The key is derived from SESSION_SECRET, so it needs no
// storage; changing the version string (or the secret) retires old links.
export const guidesKey = () => createHmac("sha256", secret()).update("guides-link-v1").digest("base64url").slice(0, 24);
export function checkGuidesKey(key: string) {
  const expected = Buffer.from(guidesKey());
  const given = Buffer.from(key);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
