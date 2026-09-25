"use client";

import { useState } from "react";
import { send } from "@/lib/client";
import { CONFIRM } from "@/lib/schema";

// Every choice is a rounded tile; nothing is a dropdown or a square box.
export default function ConfirmForm() {
  const [f, setF] = useState({ name: "", discord: "", attend: false, readings: false, mixer: "" });
  const [survey, setSurvey] = useState<(number | null)[]>(CONFIRM.survey.map(() => null));
  // Item 6 only follows a high enough answer to item 5.
  const asked = CONFIRM.survey.map((item) => !("askIf" in item) || (survey[item.askIf.item] ?? 0) >= item.askIf.atLeast);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!f.attend || !f.readings) return setError("Confirm both commitments.");
    if (!f.mixer || survey.some((v, i) => asked[i] && v === null)) return setError("Answer every question.");
    setBusy(true);
    const result = await send("POST", "/api/confirm", { ...f, survey: survey.map((v, i) => (asked[i] ? v : null)) });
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

      {CONFIRM.survey.map(
        (item, i) =>
          asked[i] && (
            <div key={item.text}>
              <p className="text-[15px] font-semibold">{item.text}</p>
              <Scale
                label={item.text}
                choices={CONFIRM.scales[item.scale]}
                numbered
                value={survey[i] === null ? "" : CONFIRM.scales[item.scale][survey[i]! - 1]}
                onChange={(v) => setSurvey((list) => list.map((x, j) => (j === i ? CONFIRM.scales[item.scale].indexOf(v as never) + 1 : x)))}
              />
            </div>
          ),
      )}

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
function Scale({
  label,
  choices,
  value,
  onChange,
  numbered = false,
}: {
  label: string;
  choices: readonly string[];
  value: string;
  onChange: (v: string) => void;
  // Show each step's number (1 to 7) above its words.
  numbered?: boolean;
}) {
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
            className={`flex min-h-[76px] items-center gap-3 rounded-[14px] ${numbered ? "px-2" : "px-3"} py-3 text-left text-[13.5px] leading-snug font-semibold transition-[background-color,color,transform] sm:flex-col sm:justify-between sm:text-center ${
              on ? "bg-accent text-white shadow-[0_6px_16px_rgba(80,22,132,0.25)] sm:-translate-y-0.5" : "text-text hover:text-accent"
            }`}
          >
            {numbered ? (
              <span aria-hidden className={`w-6 shrink-0 text-[20px] leading-none font-semibold tabular-nums sm:w-auto ${on ? "text-white" : "text-accent"}`}>
                {i + 1}
              </span>
            ) : (
              <span aria-hidden className="flex h-5 shrink-0 items-end gap-[3px]">
                {choices.map((_, j) => (
                  <span
                    key={j}
                    className={`w-[5px] rounded-full ${j <= i ? (on ? "bg-white" : "bg-accent/60") : on ? "bg-white/30" : "bg-accent/15"}`}
                    style={{ height: `${6 + (j / Math.max(1, n - 1)) * 14}px` }}
                  />
                ))}
              </span>
            )}
            <span className={numbered ? "text-[12px] leading-tight font-medium sm:text-[11.5px]" : ""}>{c}</span>
          </button>
        );
      })}
    </div>
  );
}
