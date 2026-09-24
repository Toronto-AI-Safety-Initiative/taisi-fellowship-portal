"use client";

import Link from "next/link";
import { useState } from "react";
import { send } from "@/lib/client";

export default function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const result = await send("POST", "/api/auth/login", { email, password });
    if (result.ok) {
      window.location.href = "/";
    } else {
      setBusy(false);
      setError(result.error);
    }
  }

  return (
    <>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="email" className="text-sm font-semibold">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            className="field mt-1.5"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="password" className="text-sm font-semibold">
            Password
          </label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            className="field mt-1.5"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {error && (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn-primary w-full" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
      <div className="mt-6 space-y-2 border-t border-line pt-5 text-[15px]">
        <p>
          First time here?{" "}
          <Link href="/setup" className="link font-semibold">
            Set up your account
          </Link>
        </p>
        <p>
          <Link href="/setup?reset=1" className="link">
            Forgot your password?
          </Link>
        </p>
      </div>
    </>
  );
}
