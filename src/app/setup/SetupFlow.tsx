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

  if (step.kind === "unknown") {
    return <AskOrganizers email={email.trim()} onBack={back} />;
  }

  if (step.kind === "taken") {
    return (
      <div>
        <p className="text-[15px] leading-relaxed">
          You already have an account{step.hint ? <> under {step.hint}</> : null}. Sign in with that email, or reset its password.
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

// An email that isn't on any application: they can try another, or send
// their name so an organizer can match them and email them a link.
function AskOrganizers({ email, onBack }: { email: string; onBack: () => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const result = await send("POST", "/api/auth/request", { email, name });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setSent(true);
  }

  if (sent) {
    return (
      <div>
        <p className="text-[15px] leading-relaxed">
          Thanks. An organizer will match you to your application and email a link to <strong>{email}</strong>.
        </p>
        <button type="button" className="btn btn-secondary mt-6" onClick={onBack}>
          Back
        </button>
      </div>
    );
  }

  return (
    <div>
      <p className="text-[15px] leading-relaxed">
        We couldn't find <strong>{email}</strong>. Use the email you applied with. If you applied with more than one, try the other.
      </p>
      <form onSubmit={ask} className="mt-5 space-y-3 border-t border-line pt-5">
        <label htmlFor="name" className="block text-sm font-semibold">
          Or tell us your name and we&apos;ll set you up with this email
        </label>
        <input id="name" autoComplete="name" required className="field" value={name} onChange={(e) => setName(e.target.value)} />
        {error && (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        )}
        <div className="flex gap-3">
          <button type="submit" className="btn btn-primary" disabled={busy || !name.trim()}>
            {busy ? "Sending…" : "Send to organizers"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onBack}>
            Back
          </button>
        </div>
      </form>
    </div>
  );
}
