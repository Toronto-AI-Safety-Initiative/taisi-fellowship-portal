"use client";

import { useState } from "react";
import { send } from "@/lib/client";

export default function SetPasswordForm({ token, email }: { token: string; email: string }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) return setError("The two passwords don't match.");
    setBusy(true);
    setError("");
    const result = await send("POST", "/api/auth/password", { token, password });
    if (result.ok) {
      window.location.href = "/";
    } else {
      setBusy(false);
      setError(result.error);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {/* Lets password managers save the pair under the right email. */}
      <input type="email" autoComplete="username" value={email} readOnly hidden />
      <div>
        <label htmlFor="password" className="text-sm font-semibold">
          Password
        </label>
        <input
          id="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          className="field mt-1.5"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <p className="mt-1.5 text-[13px] text-muted">At least 8 characters.</p>
      </div>
      <div>
        <label htmlFor="confirm" className="text-sm font-semibold">
          Type it again
        </label>
        <input
          id="confirm"
          type="password"
          autoComplete="new-password"
          required
          className="field mt-1.5"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
      </div>
      {error && (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary w-full" disabled={busy}>
        {busy ? "Saving…" : "Save and sign in"}
      </button>
    </form>
  );
}
