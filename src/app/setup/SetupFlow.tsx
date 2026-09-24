"use client";

import Link from "next/link";
import { useState } from "react";
import { send } from "@/lib/client";

type Step = { kind: "email" } | { kind: "sent"; reset: boolean } | { kind: "unknown" } | { kind: "taken"; hint: string };

export default function SetupFlow() {
  const [step, setStep] = useState<Step>({ kind: "email" });
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const back = () => setStep({ kind: "email" });

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const result = await send<{ status: string; reset?: boolean; hint?: string }>("POST", "/api/auth/start", { email });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    const d = result.data;
    if (d.status === "sent") setStep({ kind: "sent", reset: !!d.reset });
    else if (d.status === "taken") setStep({ kind: "taken", hint: d.hint || "" });
    else setStep({ kind: "unknown" });
  }

  if (step.kind === "sent") {
    return (
      <div>
        <p className="text-[15px] leading-relaxed">
          We sent a link to <strong>{email.trim()}</strong>. Open it to {step.reset ? "choose a new password" : "confirm your email and choose a password"}. It works for two hours.
        </p>
        <p className="mt-4 text-sm text-muted">Not there after a few minutes? Check your spam folder, or go back and try again.</p>
        <button type="button" className="btn btn-secondary mt-6" onClick={back}>
          Back
        </button>
      </div>
    );
  }

  if (step.kind === "unknown" || step.kind === "taken") {
    return (
      <div>
        <p className="text-[15px] leading-relaxed">
          {step.kind === "unknown" ? (
            <>
              We couldn't find <strong>{email.trim()}</strong>. Use the email you applied with. If you applied with more than one, try the other.
            </>
          ) : (
            <>
              You already have an account{step.hint ? <> under {step.hint}</> : null}. Sign in with that email, or reset its password.
            </>
          )}
        </p>
        <p className="mt-4 text-sm text-muted">
          Still stuck? Email <a className="link" href="mailto:julian@taisi.ca">julian@taisi.ca</a>.
        </p>
        <button type="button" className="btn btn-secondary mt-6" onClick={back}>
          Back
        </button>
      </div>
    );
  }

  return (
    <>
      <form onSubmit={start} className="space-y-4">
        <div>
          <label htmlFor="email" className="text-sm font-semibold">
            Email you applied with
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
        {error && (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn-primary w-full" disabled={busy}>
          {busy ? "Sending…" : "Send me a link"}
        </button>
      </form>
      <p className="mt-6 border-t border-line pt-5 text-[15px]">
        Already set up?{" "}
        <Link href="/login" className="link font-semibold">
          Sign in
        </Link>
      </p>
    </>
  );
}
