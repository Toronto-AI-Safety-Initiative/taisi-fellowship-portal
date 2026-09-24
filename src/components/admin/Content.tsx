"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Reading, Week } from "@/lib/data";
import { send } from "@/lib/client";
import Chips from "@/components/Chips";
import { WEEK_NUMBERS } from "@/lib/schema";

// Edits what fellows and facilitators see each week: the week's text and
// guide, and its readings. Everything saves to the Weeks and Readings
// tables. Text fields take Markdown.
export default function AdminContent({ weeks, readings }: { weeks: Week[]; readings: Reading[] }) {
  const [selected, setSelected] = useState(() => weeks.find((w) => w.published)?.number ?? 0);
  const week = weeks.find((w) => w.number === selected);
  const list = readings.filter((r) => r.week === selected);
  const sections = [...new Set(["Core", "Recommended", "Extra", ...readings.map((r) => r.section)])];

  return (
    <div>
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Week">
        {WEEK_NUMBERS.map((n) => {
          const w = weeks.find((x) => x.number === n);
          return (
            <button
              key={n}
              type="button"
              role="tab"
              aria-selected={n === selected}
              onClick={() => setSelected(n)}
              className={`border px-3 py-1.5 text-[14px] font-semibold ${n === selected ? "border-accent bg-accent text-white" : "border-line text-text-secondary hover:border-accent"}`}
            >
              Week {n}
              <span className={`ml-2 text-[11px] font-normal ${n === selected ? "text-white/80" : "text-muted"}`}>
                {!w ? "empty" : w.published ? "live" : "hidden"}
              </span>
            </button>
          );
        })}
      </div>

      <WeekForm key={`${selected}:${JSON.stringify(week)}`} number={selected} week={week} />

      <h3 className="mt-10 text-[18px] font-semibold">Readings</h3>
      <p className="mt-1 text-[14px] text-text-secondary">Grouped by section on the page, in the order below.</p>
      <datalist id="sections">
        {sections.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <ul className="card mt-3 px-4">
        {list.map((r, i) => (
          <ReadingRow
            key={`${r.id}:${JSON.stringify(r)}:${i}`}
            reading={r}
            order={list.map((x) => x.id)}
            index={i}
            others={list.filter((x) => x.id !== r.id && !x.partOf)}
          />
        ))}
        {list.length === 0 && <li className="py-4 text-[14px] text-muted">No readings for this week yet.</li>}
      </ul>
      <AddReading key={selected} week={selected} others={list.filter((x) => !x.partOf)} />
    </div>
  );
}

function useSave() {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");
  async function run(method: string, url: string, body: unknown, after?: () => void) {
    setState("saving");
    setError("");
    const result = await send(method, url, body);
    if (!result.ok) {
      setState("idle");
      setError(result.error);
      return false;
    }
    setState("saved");
    after?.();
    router.refresh();
    return true;
  }
  return { state, error, run, setState };
}

function WeekForm({ number, week }: { number: number; week?: Week }) {
  const [f, setF] = useState({
    title: week?.title ?? "",
    published: week?.published ?? false,
    goals: week?.goals ?? "",
    guide: week?.guide ?? "",
  });
  const { state, error, run, setState } = useSave();
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setState("idle");
  };

  return (
    <form
      className="card mt-6 p-4 sm:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        run("PUT", "/api/admin/weeks", { number, ...f });
      }}
    >
      <div className="flex flex-wrap items-end gap-4">
        <label className="block min-w-[240px] flex-1">
          <span className="text-[13px] font-semibold">Week {number} title</span>
          <input className="field mt-1" value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. AI progress" />
        </label>
        <label className="flex items-center gap-2 pb-2.5 text-[14px] font-semibold">
          <input type="checkbox" className="h-4 w-4 accent-accent" checked={f.published} onChange={(e) => set("published", e.target.checked)} />
          Visible to fellows
        </label>
      </div>
      <Area label="About this week" hint="Goals and framing, shown above the readings." value={f.goals} onChange={(v) => set("goals", v)} rows={6} />
      <Area label="Facilitator guide" hint="Only facilitators see this." value={f.guide} onChange={(v) => set("guide", v)} rows={14} />
      <p className="mt-2 text-[12px] text-muted">
        Formatting: **bold**, - bullet lists, ### headings, [link text](https://…).
      </p>
      <div className="mt-4 flex items-center gap-3">
        <button type="submit" className="btn btn-primary" disabled={state === "saving"}>
          {state === "saving" ? "Saving…" : "Save week"}
        </button>
        {state === "saved" && <span className="text-[13px] text-muted">Saved. Live within a minute.</span>}
        {error && <span className="text-[13px] text-danger">{error}</span>}
      </div>
    </form>
  );
}

type Draft = { title: string; url: string; section: string; time: string; note: string; partOf: string };

function ReadingFields({ d, set, others }: { d: Draft; set: (k: keyof Draft, v: string) => void; others: Reading[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-[1fr_180px_140px]">
      <label className="block sm:col-span-3">
        <span className="text-[13px] font-semibold">Title</span>
        <input className="field mt-1" value={d.title} onChange={(e) => set("title", e.target.value)} required />
      </label>
      <label className="block">
        <span className="text-[13px] font-semibold">Link</span>
        <input className="field mt-1" type="url" placeholder="https://…" value={d.url} onChange={(e) => set("url", e.target.value)} />
      </label>
      <label className="block">
        <span className="text-[13px] font-semibold">Section</span>
        <input className="field mt-1" list="sections" value={d.section} onChange={(e) => set("section", e.target.value)} />
      </label>
      <label className="block">
        <span className="text-[13px] font-semibold">Time</span>
        <input className="field mt-1" placeholder="e.g. 15 min" value={d.time} onChange={(e) => set("time", e.target.value)} />
      </label>
      <label className="block sm:col-span-3">
        <span className="text-[13px] font-semibold">Note</span>
        <input className="field mt-1" placeholder="Optional line under the title" value={d.note} onChange={(e) => set("note", e.target.value)} />
      </label>
      {others.length > 0 && (
        <div className="sm:col-span-3">
          <Chips
            label="Part of"
            size="sm"
            options={["", ...others.map((r) => r.id)]}
            value={d.partOf}
            onChange={(v) => set("partOf", v)}
            format={(id) => (id ? others.find((r) => r.id === id)?.title ?? "" : "Its own reading")}
          />
        </div>
      )}
    </div>
  );
}

function ReadingRow({ reading, order, index, others }: { reading: Reading; order: string[]; index: number; others: Reading[] }) {
  const [editing, setEditing] = useState(false);
  const [d, setD] = useState<Draft>({
    title: reading.title,
    url: reading.url,
    section: reading.section,
    time: reading.time,
    note: reading.note,
    partOf: reading.partOf,
  });
  const { state, error, run } = useSave();

  function moveTo(target: number) {
    const next = [...order];
    next.splice(index, 1);
    next.splice(target, 0, reading.id);
    run("PATCH", "/api/admin/readings", { order: next });
  }

  return (
    <li className="border-b border-line py-3 last:border-b-0">
      <div className="flex items-start gap-3">
        <div className="flex flex-col">
          <button type="button" className="px-1 text-muted hover:text-accent disabled:opacity-30" disabled={index === 0 || state === "saving"} onClick={() => moveTo(index - 1)} aria-label={`Move ${reading.title} up`}>
            ▲
          </button>
          <button type="button" className="px-1 text-muted hover:text-accent disabled:opacity-30" disabled={index === order.length - 1 || state === "saving"} onClick={() => moveTo(index + 1)} aria-label={`Move ${reading.title} down`}>
            ▼
          </button>
        </div>
        <div className="min-w-0 flex-1">
          {editing ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run("PATCH", "/api/admin/readings", { id: reading.id, ...d }, () => setEditing(false));
              }}
            >
              <ReadingFields d={d} set={(k, v) => setD((x) => ({ ...x, [k]: v }))} others={others} />
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button type="submit" className="btn btn-primary" disabled={state === "saving"}>
                  Save
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setEditing(false)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="ml-auto text-[13px] font-semibold text-danger hover:underline"
                  onClick={() => {
                    if (confirm(`Delete "${reading.title}"? Fellows' ratings of it are kept in Airtable.`)) run("DELETE", "/api/admin/readings", { id: reading.id });
                  }}
                >
                  Delete reading
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <div className="min-w-0">
                <p className="text-[15px] font-semibold">{reading.title}</p>
                <p className="truncate text-[13px] text-muted">
                  {reading.partOf ? `Part of ${others.find((r) => r.id === reading.partOf)?.title ?? "another reading"}` : reading.section}
                  {reading.time && ` · ${reading.time}`}
                  {reading.url && ` · ${reading.url}`}
                </p>
              </div>
              <button type="button" className="text-[13px] font-semibold text-accent hover:underline" onClick={() => setEditing(true)}>
                Edit
              </button>
            </div>
          )}
          {error && <p className="mt-2 text-[13px] text-danger">{error}</p>}
        </div>
      </div>
    </li>
  );
}

function AddReading({ week, others }: { week: number; others: Reading[] }) {
  const empty: Draft = { title: "", url: "", section: "Core", time: "", note: "", partOf: "" };
  const [d, setD] = useState(empty);
  const [open, setOpen] = useState(false);
  const { state, error, run } = useSave();

  if (!open) {
    return (
      <button type="button" className="btn btn-secondary mt-4" onClick={() => setOpen(true)}>
        Add a reading
      </button>
    );
  }
  return (
    <form
      className="card mt-4 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run("POST", "/api/admin/readings", { week, ...d }, () => setD(empty));
      }}
    >
      <ReadingFields d={d} set={(k, v) => setD((x) => ({ ...x, [k]: v }))} others={others} />
      <div className="mt-3 flex items-center gap-3">
        <button type="submit" className="btn btn-primary" disabled={state === "saving"}>
          {state === "saving" ? "Adding…" : "Add to week " + week}
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>
          Done
        </button>
        {state === "saved" && <span className="text-[13px] text-muted">Added</span>}
        {error && <span className="text-[13px] text-danger">{error}</span>}
      </div>
    </form>
  );
}

function Area({ label, hint, value, onChange, rows }: { label: string; hint: string; value: string; onChange: (v: string) => void; rows: number }) {
  return (
    <label className="mt-4 block">
      <span className="text-[13px] font-semibold">{label}</span>
      <span className="ml-2 text-[12px] text-muted">{hint}</span>
      <textarea className="field mt-1 font-mono text-[13px]" rows={rows} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
