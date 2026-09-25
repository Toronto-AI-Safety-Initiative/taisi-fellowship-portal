"use client";

import { useState } from "react";
import { send } from "@/lib/client";
import { CONFIRM } from "@/lib/schema";

// Every choice is a rounded button; nothing is a dropdown or a square box.
export default function ConfirmForm() {
  const [f, setF] = useState({ name: "", discord: "", attend: false, readings: false, career: "", explain: "", mixer: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!f.attend || !f.readings) return setError("Confirm both commitments.");
    if (!f.career || !f.explain || !f.mixer) return setError("Answer every question.");
    setBusy(true);
    const result = await send("POST", "/api/confirm", f);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setSent(true);
  }

  if (sent) return <p className="mt-6 text-[16px] leading-relaxed">Thanks, you&apos;re confirmed. See you at your first session.</p>;

  return (
    <form onSubmit={submit} className="mt-8 space-y-9">
      <label className="block">
        <span className="text-[15px] font-semibold">Name</span>
        <input className="field mt-2 rounded-full px-4" autoComplete="name" required value={f.name} onChange={(e) => set("name", e.target.value)} />
      </label>
      <label className="block">
        <span className="text-[15px] font-semibold">Discord ID</span>
        <input className="field mt-2 rounded-full px-4" required value={f.discord} onChange={(e) => set("discord", e.target.value)} />
      </label>

      <div className="space-y-3">
        <Commit on={f.attend} onClick={() => set("attend", !f.attend)} text={CONFIRM.attend} />
        <Commit on={f.readings} onClick={() => set("readings", !f.readings)} text={CONFIRM.readings} />
      </div>

      <Choice question={CONFIRM.career.question} choices={CONFIRM.career.choices} value={f.career} onChange={(v) => set("career", v)} />
      <Choice question={CONFIRM.explain.question} choices={CONFIRM.explain.choices} value={f.explain} onChange={(v) => set("explain", v)} scale />

      <div>
        <p className="text-[15px] leading-relaxed">
          TAISI would like to host a social. Would you be able to attend a TAISI x TL mixer on <strong>Thursday, November 12 at 7 pm</strong>? We&apos;ll
          adjust timing for your cohort that week if your meeting time conflicts. Mark your calendar!
        </p>
        <div className="mt-3">
          <Pills label={CONFIRM.mixer.question} choices={CONFIRM.mixer.choices} value={f.mixer} onChange={(v) => set("mixer", v)} />
        </div>
      </div>

      {error && (
        <p className="text-[14px] text-danger" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary rounded-full px-6" disabled={busy}>
        {busy ? "Sending…" : "Confirm"}
      </button>
    </form>
  );
}

// A commitment: a rounded toggle with a check, instead of a checkbox.
function Commit({ on, onClick, text }: { on: boolean; onClick: () => void; text: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-left text-[15px] transition-colors ${
        on ? "bg-accent text-white" : "bg-black/[0.04] text-text hover:bg-accent/10"
      }`}
    >
      <span
        aria-hidden
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[12px] font-bold ${on ? "bg-white text-accent" : "bg-white text-transparent ring-1 ring-line"}`}
      >
        ✓
      </span>
      {text}
    </button>
  );
}

function Choice({
  question,
  choices,
  value,
  onChange,
  scale = false,
}: {
  question: string;
  choices: readonly string[];
  value: string;
  onChange: (v: string) => void;
  scale?: boolean;
}) {
  return (
    <div>
      <p className="text-[15px] font-semibold">{question}</p>
      <div className="mt-3">
        <Pills label={question} choices={choices} value={value} onChange={onChange} scale={scale} />
      </div>
    </div>
  );
}

// Rounded choice buttons. A `scale` runs left to right in one even row, so
// it reads as a scale from one end to the other.
function Pills({ label, choices, value, onChange, scale = false }: { label: string; choices: readonly string[]; value: string; onChange: (v: string) => void; scale?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className={scale ? "grid grid-cols-5 gap-1.5" : "flex flex-wrap gap-2"}>
      {choices.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          onClick={() => onChange(c)}
          className={`rounded-full px-3.5 py-2 text-[14px] font-semibold transition-colors ${scale ? "px-1 text-center text-[13px] leading-tight" : ""} ${
            value === c ? "bg-accent text-white" : "bg-black/[0.04] text-text-secondary hover:bg-accent/10 hover:text-accent"
          }`}
        >
          {c}
        </button>
      ))}
    </div>
  );
}
