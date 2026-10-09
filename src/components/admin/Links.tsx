"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { send, type Result } from "@/lib/client";

// The links behind the portal's buttons, then each cohort's doc (the
// top bar's Cohort doc button). Each saves on its own.
export default function AdminLinks({ settings, cohorts }: { settings: { name: string; help: string; url: string }[]; cohorts: { id: string; label: string; doc: string }[] }) {
  return (
    <>
      <ul className="card px-5">
        {settings.map((s) => (
          <LinkRow key={s.name} {...s} save={(url) => send<{ url: string }>("PUT", "/api/admin/settings", { name: s.name, url })} />
        ))}
      </ul>
      <h2 className="mt-8 mb-2 text-[16px] font-semibold">Cohort docs</h2>
      <ul className="card px-5">
        {cohorts.map((c) => (
          <LinkRow
            key={c.id}
            name={c.label}
            help="The Cohort doc button for this cohort's fellows and facilitator."
            url={c.doc}
            save={async (url) => {
              const result = await send("PATCH", "/api/admin/cohorts", { id: c.id, sessionDoc: url });
              return result.ok ? { ok: true as const, data: { url: url.trim() } } : result;
            }}
          />
        ))}
      </ul>
    </>
  );
}

function LinkRow({ name, help, url, save: saveUrl }: { name: string; help: string; url: string; save: (url: string) => Promise<Result<{ url: string }>> }) {
  const router = useRouter();
  const [value, setValue] = useState(url);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setState("saving");
    setError("");
    const result = await saveUrl(value);
    if (!result.ok) {
      setState("idle");
      return setError(result.error);
    }
    setValue(result.data.url);
    setState("saved");
    router.refresh();
  }

  return (
    <li className="border-b border-line py-4 last:border-b-0">
      <form onSubmit={save}>
        <label htmlFor={name} className="text-[15px] font-semibold">
          {name}
        </label>
        <p className="text-[13px] text-muted">{help}</p>
        <div className="mt-2 flex max-w-[720px] gap-2">
          <input
            id={name}
            type="url"
            className="field"
            placeholder="https://…"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setState("idle");
            }}
          />
          <button type="submit" className="btn btn-secondary shrink-0" disabled={state === "saving" || value === url}>
            {state === "saving" ? "Saving…" : "Save"}
          </button>
        </div>
        {state === "saved" && <p className="mt-1.5 text-[13px] text-muted">Saved. Buttons update within a minute.</p>}
        {error && <p className="mt-1.5 text-[13px] text-danger">{error}</p>}
      </form>
    </li>
  );
}
