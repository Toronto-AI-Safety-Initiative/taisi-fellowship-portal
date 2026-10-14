"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { send, type Result } from "@/lib/client";

// The links behind the portal's buttons, then each cohort's doc (the
// top bar's Cohort doc button). Each saves on its own.
export default function AdminLinks({
  settings,
  cohorts,
  announcement,
}: {
  settings: { name: string; help: string; url: string }[];
  cohorts: { id: string; label: string; doc: string }[];
  announcement: { text: string; url: string; until: string };
}) {
  return (
    <>
      <AnnouncementForm {...announcement} />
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

// The amber banner at the bottom left of every portal page. Empty text takes
// it down.
function AnnouncementForm({ text, url, until }: { text: string; url: string; until: string }) {
  const router = useRouter();
  const [value, setValue] = useState({ text, url, until });
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");
  const changed = value.text !== text || value.url !== url || value.until !== until;

  async function save(next: { text: string; url: string; until: string }) {
    setState("saving");
    setError("");
    const result = await send("PUT", "/api/admin/announcement", next);
    if (!result.ok) {
      setState("idle");
      return setError(result.error);
    }
    setValue(next);
    setState("saved");
    router.refresh();
  }

  return (
    <form
      className="card mb-8 space-y-3 px-5 py-4"
      onSubmit={(e) => {
        e.preventDefault();
        save(value);
      }}
    >
      <div>
        <p className="text-[15px] font-semibold">Announcement banner</p>
        <p className="text-[13px] text-muted">
          Shown at the bottom left of every fellow&apos;s and facilitator&apos;s page until they close it, or until the time below. The first line is the headline; put **stars** around words to bold them. Empty takes it down.
        </p>
      </div>
      <label className="block max-w-[720px]">
        <span className="text-[13px] font-semibold">Text</span>
        <textarea className="field mt-1" rows={2} value={value.text} onChange={(e) => (setValue({ ...value, text: e.target.value }), setState("idle"))} />
      </label>
      <label className="block max-w-[720px]">
        <span className="text-[13px] font-semibold">Luma link</span>
        <input type="url" className="field mt-1" placeholder="https://luma.com/…" value={value.url} onChange={(e) => (setValue({ ...value, url: e.target.value }), setState("idle"))} />
      </label>
      <label className="block max-w-[320px]">
        <span className="text-[13px] font-semibold">Show until</span>
        <span className="ml-1.5 text-[12.5px] text-muted">optional, Toronto time</span>
        <input type="datetime-local" className="field mt-1" value={value.until} onChange={(e) => (setValue({ ...value, until: e.target.value }), setState("idle"))} />
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" className="btn btn-primary px-3 py-1.5 text-[13px]" disabled={state === "saving" || !changed}>
          {state === "saving" ? "Saving…" : "Save"}
        </button>
        {(text || url) && (
          <button type="button" className="text-[13px] font-semibold text-muted hover:text-danger" onClick={() => save({ text: "", url: "", until: "" })}>
            Take down
          </button>
        )}
        {state === "saved" && <span className="text-[13px] text-muted">Saved. Pages update within a minute.</span>}
      </div>
      {error && <p className="text-[13px] text-danger">{error}</p>}
    </form>
  );
}
