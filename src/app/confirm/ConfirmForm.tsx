"use client";

import { useEffect, useState } from "react";
import { send } from "@/lib/client";
import type { ConfirmAnswers } from "@/lib/data";
import { CONFIRM } from "@/lib/schema";

// Every choice is a rounded rectangle; nothing is a dropdown or a square box.
export default function ConfirmForm({
  initial,
  editing = false,
  onDone,
  onDirty,
}: {
  // Answers to start from: the fellow's name and email, or all their
  // earlier answers when they're editing.
  initial?: Partial<ConfirmAnswers>;
  editing?: boolean;
  onDone?: () => void;
  // Told whether anything has been answered, so closing can ask first.
  onDirty?: (dirty: boolean) => void;
}) {
  const [start] = useState(() => ({
    f: {
      name: initial?.name ?? "",
      email: initial?.email ?? "",
      discord: initial?.discord ?? "",
      attend: initial?.attend ?? false,
      readings: initial?.readings ?? false,
      mixer: initial?.mixer ?? "",
      excitement: initial?.excitement ?? null,
      anythingElse: initial?.anythingElse ?? "",
    },
    survey: CONFIRM.survey.map((_, i) => initial?.survey?.[i] ?? null),
  }));
  const [f, setF] = useState(start.f);
  const [survey, setSurvey] = useState<(number | null)[]>(start.survey);
  // Item 6 only follows a high enough answer to item 5.
  const asked = CONFIRM.survey.map(
    (item) =>
      !("askIf" in item) ||
      (survey[item.askIf.item] ?? 0) >= item.askIf.atLeast,
  );
  const optional = (i: number) => "optional" in CONFIRM.survey[i];
  const required = (i: number) => asked[i] && !optional(i);
  // Survey items in the order shown: the `first` one, the other required
  // ones, then the optional ones under the Optional heading.
  const rank = (i: number) =>
    "first" in CONFIRM.survey[i] ? -1 : optional(i) ? 1 : 0;
  const order = CONFIRM.survey
    .map((_, i) => i)
    .sort((a, b) => rank(a) - rank(b) || a - b);
  const item = (i: number) => {
    const q = CONFIRM.survey[i];
    return (
      asked[i] && (
        <Question key={q.text} text={q.text}>
          <Likert
            label={q.text}
            labels={CONFIRM.scales[q.scale]}
            value={survey[i]}
            onChange={(v) =>
              setSurvey((list) => list.map((x, j) => (j === i ? v : x)))
            }
          />
        </Question>
      )
    );
  };
  const dirty = JSON.stringify({ f, survey }) !== JSON.stringify(start);
  useEffect(() => onDirty?.(dirty), [dirty, onDirty]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) =>
    setF((x) => ({ ...x, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!f.attend || !f.readings) return setError("Confirm both commitments.");
    if (survey.some((v, i) => required(i) && v === null))
      return setError("Answer every required question.");
    setBusy(true);
    const result = await send("POST", "/api/confirm", {
      ...f,
      survey: survey.map((v, i) => (asked[i] ? v : null)),
    });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setSent(true);
    onDone?.();
  }

  if (sent)
    return (
      <p className="mt-6 text-[16px] leading-relaxed">
        Thanks, you&apos;re confirmed. See you at your first session.
      </p>
    );

  return (
    <form
      onSubmit={submit}
      className={`${initial ? "" : "mt-8"} space-y-8`}
    >
      <label className="block">
        <span className="text-[15px] font-semibold">Preferred name</span>
        <input
          className="field mt-2 rounded-[12px] px-4 py-2.5"
          autoComplete="given-name"
          required
          value={f.name}
          onChange={(e) => set("name", e.target.value)}
        />
      </label>
      <label className="block">
        <span className="text-[15px] font-semibold">Email</span>
        <input
          className="field mt-2 rounded-[12px] px-4 py-2.5"
          type="email"
          autoComplete="email"
          required
          value={f.email}
          onChange={(e) => set("email", e.target.value)}
        />
      </label>
      <label className="block">
        <span className="text-[15px] font-semibold">Discord ID</span>
        <input
          className="field mt-2 rounded-[12px] px-4 py-2.5"
          required
          value={f.discord}
          onChange={(e) => set("discord", e.target.value)}
        />
        <span className="mt-1.5 block text-[13px] text-text-secondary">
          Make sure it&apos;s your Discord ID, not your username.
        </span>
      </label>

      <div className="space-y-2">
        <Commit
          on={f.attend}
          onClick={() => set("attend", !f.attend)}
          text={CONFIRM.attend}
        />
        <Commit
          on={f.readings}
          onClick={() => set("readings", !f.readings)}
          text={CONFIRM.readings}
        />
      </div>

      {order.filter((i) => rank(i) <= 0).map(item)}

      <p className="pt-2 text-[12px] font-semibold tracking-[0.1em] text-muted uppercase">
        Optional
      </p>

      <Question
        text={
          <>
            Would you be able to attend a TAISI x Trajectory Labs mixer on{" "}
            <strong>Thursday, November 12 at 7 pm</strong>? We&apos;ll adjust
            timing for your cohort that week if your meeting time conflicts.
          </>
        }
      >
        <Options
          label={CONFIRM.mixer.question}
          choices={CONFIRM.mixer.choices}
          value={f.mixer}
          onChange={(v) => set("mixer", v)}
        />
      </Question>

      <Question text={CONFIRM.excitement}>
        <Likert
          label={CONFIRM.excitement}
          labels={TEN}
          value={f.excitement}
          onChange={(v) => set("excitement", v)}
          numbersOnly
        />
      </Question>

      {order.filter((i) => rank(i) === 1).map(item)}

      <label className="block">
        <span className="text-[15px] leading-relaxed font-medium">
          {CONFIRM.anythingElse}
        </span>
        <textarea
          className="field mt-2.5 rounded-[12px] px-4 py-2.5"
          rows={3}
          value={f.anythingElse}
          onChange={(e) => set("anythingElse", e.target.value)}
        />
      </label>

      {error && (
        <p className="text-[14px] text-danger" role="alert">
          {error}
        </p>
      )}
      <button
        type="submit"
        className="btn btn-primary rounded-[12px] px-7 py-2.5"
        disabled={busy}
      >
        {busy ? "Sending…" : editing ? "Save changes" : "Confirm"}
      </button>
    </form>
  );
}

function Question({
  text,
  children,
}: {
  text: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="text-[15px] leading-relaxed font-medium">{text}</p>
      <div className="mt-2.5">{children}</div>
    </div>
  );
}

// A commitment: a rounded rectangle with a round check, instead of a checkbox.
function Commit({
  on,
  onClick,
  text,
}: {
  on: boolean;
  onClick: () => void;
  text: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-[12px] px-4 py-2.5 text-left text-[15px] transition-colors ${
        on
          ? "bg-accent text-white"
          : "bg-accent/[0.05] text-text hover:bg-accent/10"
      }`}
    >
      <span
        aria-hidden
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold transition-colors ${
          on
            ? "bg-white text-accent"
            : "bg-white text-transparent ring-1 ring-accent/25"
        }`}
      >
        ✓
      </span>
      {text}
    </button>
  );
}

// Colours for a scale step from -1 (the low end) through 0 (the middle) to
// 1 (the high end): red, grey, green, deeper towards the ends.
const RED = [177, 71, 83];
const GREEN = [46, 158, 91];
const GREY = [133, 122, 113];
function tone(t: number, solid: boolean) {
  const [r, g, b] = t < 0 ? RED : t > 0 ? GREEN : GREY;
  const strength = Math.abs(t);
  if (solid) return { background: `rgb(${r}, ${g}, ${b})`, color: "#fff" };
  return {
    background: `rgba(${r}, ${g}, ${b}, ${t === 0 ? 0.1 : 0.08 + strength * 0.12})`,
    color: `rgb(${r * 0.8}, ${g * 0.8}, ${b * 0.8})`,
  };
}

// A 1 to 10 scale has no words for its steps, just the numbers.
const TEN = Array.from({ length: 10 }, (_, i) => String(i + 1));

// A numbered scale: a row of steps, coloured from one end to the other, with
// the end labels underneath and the picked step's words between (unless it is
// numbers only). Picking the chosen step again clears it. Steps are numbered
// from 1, or from `from` (0 for a 0 to 10 scale).
export function Likert({
  label,
  labels,
  value,
  onChange,
  numbersOnly = false,
  from = 1,
}: {
  label: string;
  labels: readonly string[];
  value: number | null;
  onChange: (v: number | null) => void;
  numbersOnly?: boolean;
  from?: number;
}) {
  const n = labels.length;
  const t = (i: number) => (i - (n - 1) / 2) / ((n - 1) / 2);
  return (
    <div>
      <div
        role="radiogroup"
        aria-label={label}
        className={`grid ${n > 7 ? "gap-1 sm:gap-1.5" : "gap-1.5"}`}
        style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
      >
        {labels.map((words, i) => {
          const on = value === i + from;
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={numbersOnly ? words : `${i + from}: ${words}`}
              title={numbersOnly ? undefined : words}
              onClick={() => onChange(on ? null : i + from)}
              style={tone(t(i), on)}
              className={`h-9 rounded-[10px] text-[14px] font-semibold tabular-nums transition-[filter,box-shadow] hover:brightness-95 ${on ? "shadow-[0_3px_10px_rgba(0,0,0,0.15)]" : ""}`}
            >
              {i + from}
            </button>
          );
        })}
      </div>
      {!numbersOnly && (
        <div className="mt-1.5 grid grid-cols-[1fr_auto_1fr] gap-2 text-[12px] leading-tight text-muted">
          <span>{labels[0]}</span>
          <span
            className="text-center font-semibold"
            style={
              value !== null
                ? { color: tone(t(value - from), false).color }
                : undefined
            }
          >
            {value !== null ? labels[value - from] : ""}
          </span>
          <span className="text-right">{labels[n - 1]}</span>
        </div>
      )}
    </div>
  );
}

// A few answers in order, coloured the same way: first red, middle grey,
// last green.
function Options({
  label,
  choices,
  value,
  onChange,
}: {
  label: string;
  choices: readonly string[];
  value: string;
  onChange: (v: string) => void;
}) {
  const n = choices.length;
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex flex-wrap gap-1.5"
    >
      {choices.map((c, i) => {
        const on = value === c;
        return (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(on ? "" : c)}
            style={tone(n > 1 ? (i - (n - 1) / 2) / ((n - 1) / 2) : 0, on)}
            className={`h-9 min-w-[96px] rounded-[10px] px-4 text-[14px] font-semibold transition-[filter,box-shadow] hover:brightness-95 ${on ? "shadow-[0_3px_10px_rgba(0,0,0,0.15)]" : ""}`}
          >
            {c}
          </button>
        );
      })}
    </div>
  );
}
