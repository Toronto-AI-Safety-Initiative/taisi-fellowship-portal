"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { send } from "@/lib/client";

// The links behind the portal's buttons. Each saves on its own.
export default function AdminLinks({ settings }: { settings: { name: string; help: string; url: string }[] }) {
  return (
    <ul className="card px-5">
      {settings.map((s) => (
        <LinkRow key={s.name} {...s} />
      ))}
    </ul>
  );
}

function LinkRow({ name, help, url }: { name: string; help: string; url: string }) {
  const router = useRouter();
  const [value, setValue] = useState(url);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setState("saving");
    setError("");
    const result = await send<{ url: string }>("PUT", "/api/admin/settings", { name, url: value });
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
