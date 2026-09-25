"use client";

import { useState } from "react";
import { send } from "@/lib/client";
import { CONFIRM } from "@/lib/schema";

// Every choice is a rounded tile; nothing is a dropdown or a square box.
export default function ConfirmForm() {
  const [f, setF] = useState({ name: "", discord: "", attend: false, readings: false, career: "", mixer: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!f.attend || !f.readings) return setError("Confirm both commitments.");
    if (!f.career || !f.mixer) return setError("Answer every question.");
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
        <input className="field mt-2 rounded-[14px] px-4 py-2.5" autoComplete="name" required value={f.name} onChange={(e) => set("name", e.target.value)} />
      </label>
      <label className="block">
        <span className="text-[15px] font-semibold">Discord ID</span>
        <input className="field mt-2 rounded-[14px] px-4 py-2.5" required value={f.discord} onChange={(e) => set("discord", e.target.value)} />
      </label>

      <div className="space-y-2.5">
        <Commit on={f.attend} onClick={() => set("attend", !f.attend)} text={CONFIRM.attend} />
        <Commit on={f.readings} onClick={() => set("readings", !f.readings)} text={CONFIRM.readings} />
      </div>

      <div>
        <p className="text-[15px] font-semibold">{CONFIRM.career.question}</p>
        <Scale label={CONFIRM.career.question} choices={CONFIRM.career.choices} value={f.career} onChange={(v) => set("career", v)} />
      </div>

      <div>
        <p className="text-[15px] leading-relaxed">
          TAISI would like to host a social. Would you be able to attend a TAISI x TL mixer on <strong>Thursday, November 12 at 7 pm</strong>? We&apos;ll
          adjust timing for your cohort that week if your meeting time conflicts. Mark your calendar!
        </p>
        <Scale label={CONFIRM.mixer.question} choices={CONFIRM.mixer.choices} value={f.mixer} onChange={(v) => set("mixer", v)} />
      </div>

      {error && (
        <p className="text-[14px] text-danger" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary rounded-[14px] px-7 py-3" disabled={busy}>
        {busy ? "Sending…" : "Confirm"}
      </button>
    </form>
  );
}

// A commitment: a rounded tile with a round check, instead of a checkbox.
function Commit({ on, onClick, text }: { on: boolean; onClick: () => void; text: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-[14px] px-4 py-3 text-left text-[15px] transition-colors ${
        on ? "bg-accent text-white" : "bg-accent/[0.05] text-text hover:bg-accent/10"
      }`}
    >
      <span
        aria-hidden
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[13px] font-bold transition-colors ${
          on ? "bg-white text-accent" : "bg-white text-transparent ring-1 ring-accent/25"
        }`}
      >
        ✓
      </span>
      {text}
    </button>
  );
}

// Choices in order, as steps along a scale: each step is shaded a little
// deeper and carries a bar that grows from left to right. One row on wider
// screens, a column (top to bottom) on phones.
function Scale({ label, choices, value, onChange }: { label: string; choices: readonly string[]; value: string; onChange: (v: string) => void }) {
  const n = choices.length;
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="mt-3 grid gap-2 sm:[grid-template-columns:repeat(var(--steps),minmax(0,1fr))]"
      style={{ "--steps": n } as React.CSSProperties}
    >
      {choices.map((c, i) => {
        const on = value === c;
        const depth = n > 1 ? i / (n - 1) : 1;
        return (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(c)}
            style={on ? undefined : { backgroundColor: `rgba(80, 22, 132, ${0.04 + depth * 0.1})` }}
            className={`flex min-h-[76px] items-center gap-3 rounded-[14px] px-3 py-3 text-left text-[13.5px] leading-snug font-semibold transition-[background-color,color,transform] sm:flex-col sm:justify-between sm:text-center ${
              on ? "bg-accent text-white shadow-[0_6px_16px_rgba(80,22,132,0.25)] sm:-translate-y-0.5" : "text-text hover:text-accent"
            }`}
          >
            <span aria-hidden className="flex h-5 shrink-0 items-end gap-[3px]">
              {choices.map((_, j) => (
                <span
                  key={j}
                  className={`w-[5px] rounded-full ${j <= i ? (on ? "bg-white" : "bg-accent/60") : on ? "bg-white/30" : "bg-accent/15"}`}
                  style={{ height: `${6 + (j / Math.max(1, n - 1)) * 14}px` }}
                />
              ))}
            </span>
            <span>{c}</span>
          </button>
        );
      })}
    </div>
  );
}
