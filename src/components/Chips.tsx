"use client";

// A row of tap-to-choose buttons, used in place of dropdowns.
export default function Chips<T extends string | number>({
  label,
  options,
  value,
  onChange,
  format = String,
  size = "md",
}: {
  label?: string;
  options: readonly T[];
  value: T | "";
  onChange: (v: T) => void;
  format?: (v: T) => string;
  size?: "sm" | "md";
}) {
  const buttons = (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={value === o}
          onClick={() => onChange(o)}
          className={`border font-semibold transition-colors ${size === "sm" ? "px-2.5 py-1 text-[12.5px]" : "px-3 py-1.5 text-[13.5px]"} ${
            value === o ? "border-accent bg-accent text-white" : "border-line text-text-secondary hover:border-accent hover:text-accent"
          }`}
        >
          {format(o)}
        </button>
      ))}
    </div>
  );
  if (!label) return buttons;
  return (
    <fieldset>
      <legend className="mb-1.5 text-[13px] font-semibold">{label}</legend>
      {buttons}
    </fieldset>
  );
}
