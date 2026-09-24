"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type Result<T = Record<string, unknown>> = { ok: true; data: T } | { ok: false; error: string };

export async function send<T = Record<string, unknown>>(method: string, url: string, body?: unknown): Promise<Result<T>> {
  try {
    const res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && !url.startsWith("/api/auth")) {
      window.location.href = "/login";
      return { ok: false, error: "Your session has ended." };
    }
    return res.ok ? { ok: true, data } : { ok: false, error: data.error || "Something went wrong. Try again." };
  } catch {
    return { ok: false, error: "You seem to be offline. Check your connection and try again." };
  }
}

export type SaveState = "idle" | "saving" | "saved" | "error";

// Saves `value` a moment after it stops changing. `flush` saves straight
// away, for blur and for leaving the page.
export function useAutosave<T>(value: T, save: (value: T) => Promise<Result>, delay = 900) {
  const [state, setState] = useState<SaveState>("idle");
  const [error, setError] = useState("");
  const saved = useRef(JSON.stringify(value));
  const latest = useRef(value);
  const saveRef = useRef(save);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  latest.current = value;
  saveRef.current = save;

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const snapshot = JSON.stringify(latest.current);
    if (snapshot === saved.current) return;
    setState("saving");
    const result = await saveRef.current(latest.current);
    if (result.ok) {
      saved.current = snapshot;
      setState(JSON.stringify(latest.current) === snapshot ? "saved" : "saving");
      setError("");
    } else {
      setState("error");
      setError(result.error);
    }
  }, []);

  const serialized = JSON.stringify(value);
  useEffect(() => {
    if (serialized === saved.current) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, delay);
    return () => clearTimeout(timer.current);
  }, [serialized, delay, flush]);

  useEffect(() => {
    const onHide = () => void flush();
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [flush]);

  return { state, error, flush };
}
