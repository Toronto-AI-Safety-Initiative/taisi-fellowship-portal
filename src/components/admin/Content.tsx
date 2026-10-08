"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Chips from "@/components/Chips";
import type { Reading, Week } from "@/lib/data";
import { send } from "@/lib/client";
import { CURRICULA, WEEK_NUMBERS } from "@/lib/schema";

// Edits each week's draft: its text, and its readings, added by pasting
// links (titles and reading times are looked up automatically). Fellows and
// facilitators keep seeing the published version until "Publish to
// dashboards" is pressed. Text fields take Markdown.

const SECTIONS = ["Core", "Optional", "Recommended", "Extra"];

// A reading as it matters for "has the draft changed since publishing".
const shape = (r: Reading) => [r.id, r.title, r.url, r.section, r.time, r.note, r.partOf, r.tag ?? "", (r.tracks ?? []).join(), r.heading ?? "", r.insteadOf ?? ""].join("\u0001");
function changedSinceLive(week: Week | undefined, readings: Reading[]) {
  if (!week?.live) return false;
  const live = week.live;
  return (
    live.title !== week.title ||
    live.goals !== week.goals ||
    (live.govTitle ?? "") !== week.govTitle ||
    (live.govGoals ?? "") !== week.govGoals ||
    (live.nextWeek ?? "") !== week.nextWeek ||
    (live.govNextWeek ?? "") !== week.govNextWeek ||
    live.guide !== week.guide ||
    live.readings.map(shape).join("\u0002") !== readings.map(shape).join("\u0002")
  );
}

export default function AdminContent({ weeks, readings }: { weeks: Week[]; readings: Reading[] }) {
  const [selected, setSelected] = useState(() => weeks.find((w) => w.live)?.number ?? 0);
  const week = weeks.find((w) => w.number === selected);
  // Each reading followed by its parts, as fellows see them.
  const inWeek = readings.filter((r) => r.week === selected);
  const ids = new Set(inWeek.map((r) => r.id));
  const list = inWeek
    .filter((r) => !r.partOf || !ids.has(r.partOf))
    .flatMap((r) => [r, ...inWeek.filter((p) => p.partOf === r.id)]);
  const status = (n: number) => {
    const w = weeks.find((x) => x.number === n);
    if (!w) return "empty";
    if (!w.live) return "draft";
    return changedSinceLive(w, readings.filter((r) => r.week === n)) ? "changes" : "live";
  };

  return (
    <div>
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Week">
        {WEEK_NUMBERS.map((n) => {
          const s = status(n);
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
                {{ empty: "empty", draft: "not published", changes: "unpublished changes", live: "live" }[s]}
              </span>
            </button>
          );
        })}
      </div>

      <PublishBar key={`pub-${selected}`} number={selected} week={week} changed={changedSinceLive(week, inWeek)} />
      <WeekForm key={`${selected}:${JSON.stringify([week?.title, week?.goals, week?.govTitle, week?.govGoals, week?.nextWeek, week?.govNextWeek, week?.guide])}`} number={selected} week={week} />

      <div className="mt-10 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-[18px] font-semibold">Readings</h3>
          <p className="mt-1 text-[14px] text-text-secondary">Shown on the page by section, in the order below.</p>
        </div>
        <AiCheck key={`ai-${selected}`} week={selected} readings={list} />
      </div>
      <AddReadings key={`add-${selected}`} week={selected} readings={list} />
      <ul className="card mt-4 px-4">
        {list.map((r, i) => (
          <ReadingRow
            key={`${r.id}:${shape(r)}:${i}`}
            reading={r}
            order={list.map((x) => x.id)}
            index={i}
            others={list.filter((x) => x.id !== r.id && !x.partOf)}
          />
        ))}
        {list.length === 0 && <li className="py-4 text-[14px] text-muted">No readings for this week yet.</li>}
      </ul>
    </div>
  );
}

function useSave() {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");
  async function run<T = Record<string, unknown>>(method: string, url: string, body: unknown, after?: (data: T) => void) {
    setState("saving");
    setError("");
    const result = await send<T>(method, url, body);
    if (!result.ok) {
      setState("idle");
      setError(result.error);
      return false;
    }
    setState("saved");
    after?.(result.data);
    router.refresh();
    return true;
  }
  return { state, error, run, setState };
}

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Toronto" });

// Publishing: nothing reaches fellows' and facilitators' pages until this.
function PublishBar({ number, week, changed }: { number: number; week?: Week; changed: boolean }) {
  const { state, error, run } = useSave();
  const [showLive, setShowLive] = useState(false);
  const live = week?.live;
  // Which tracks get this copy: "" for both, or one track.
  const [track, setTrack] = useState(live?.tracks?.length === 1 ? live.tracks[0] : "");
  const liveTrack = live?.tracks?.length === 1 ? live.tracks[0] : "";
  const trackName = (t: string) => CURRICULA.find((c) => c.track === t)?.title ?? "Both tracks";
  const dirty = changed || (!!live && track !== liveTrack);

  return (
    <div className="card mt-6 px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[14px]">
          {live ? (
            <>
              <span className="font-semibold">Live on dashboards{liveTrack && ` for the ${trackName(liveTrack)} only`}</span>
              <span className="text-muted"> · published {week?.publishedAt ? when(week.publishedAt) : ""}</span>
              {dirty && <span className="ml-2 rounded-full bg-amber-mist px-2 py-0.5 text-[12px] font-semibold text-plum-deep">Unpublished changes</span>}
            </>
          ) : (
            <span className="font-semibold">Not published. Fellows can&apos;t see this week.</span>
          )}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {live && (
            <button type="button" className="text-[13px] font-semibold text-muted hover:text-accent" onClick={() => setShowLive((v) => !v)}>
              {showLive ? "Hide live version" : "View live version"}
            </button>
          )}
          {live && (
            <button
              type="button"
              className="text-[13px] font-semibold text-muted hover:text-danger"
              onClick={() => confirm(`Hide week ${number} from fellows' dashboards?`) && run("POST", "/api/admin/publish", { week: number, action: "unpublish" })}
            >
              Unpublish
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary px-3 py-1.5 text-[13px]"
            disabled={!week || state === "saving" || (!!live && !dirty)}
            onClick={() =>
              confirm(`Publish week ${number} to ${track ? `the ${trackName(track)}'s` : "fellows' and facilitators'"} dashboards?`) &&
              run("POST", "/api/admin/publish", { week: number, tracks: track ? [track] : [] })
            }
          >
            {state === "saving" ? "Publishing…" : live ? "Publish changes" : "Publish to dashboards"}
          </button>
        </div>
      </div>
      <div className="mt-3">
        <Chips label="Publish for" size="sm" options={["", ...CURRICULA.map((c) => c.track)]} value={track} onChange={setTrack} format={trackName} />
      </div>
      {error && <p className="mt-2 text-[13px] text-danger">{error}</p>}
      {showLive && live && (
        <div className="mt-4 border-t border-line pt-4">
          <p className="text-[12px] font-semibold tracking-[0.1em] text-muted uppercase">Live version</p>
          <p className="mt-1 text-[16px] font-semibold">{live.title || `Week ${number}`}</p>
          {live.goals && <p className="mt-1 text-[14px] whitespace-pre-wrap text-text-secondary">{live.goals}</p>}
          <ul className="mt-3 space-y-1.5 text-[14px]">
            {live.readings.map((r) => (
              <li key={r.id} className={r.partOf ? "pl-5" : ""}>
                <span className="text-muted">{r.partOf ? "" : `${r.section} · `}</span>
                {r.title}
                {r.time && <span className="text-muted"> · {r.time}</span>}
                {r.note && <span className="block pl-0 text-[13px] text-muted">{r.note}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function WeekForm({ number, week }: { number: number; week?: Week }) {
  const [f, setF] = useState({
    title: week?.title ?? "",
    goals: week?.goals ?? "",
    govTitle: week?.govTitle ?? "",
    govGoals: week?.govGoals ?? "",
    nextWeek: week?.nextWeek ?? "",
    govNextWeek: week?.govNextWeek ?? "",
    guide: week?.guide ?? "",
  });
  const { state, error, run, setState } = useSave();
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setState("idle");
  };

  return (
    <form
      className="card mt-4 p-4 sm:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        run("PUT", "/api/admin/weeks", { number, ...f });
      }}
    >
      <label className="block">
        <span className="text-[13px] font-semibold">Week {number} title</span>
        <input className="field mt-1" value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. AI progress" />
      </label>
      <Area label="Intro" hint="Shown above the readings." value={f.goals} onChange={(v) => set("goals", v)} rows={5} />
      <label className="mt-4 block">
        <span className="text-[13px] font-semibold">Governance title</span>
        <span className="ml-2 text-[12px] text-muted">For governance cohorts. Empty means the same title.</span>
        <input className="field mt-1" value={f.govTitle} onChange={(e) => set("govTitle", e.target.value)} />
      </label>
      <Area label="Governance intro" hint="For governance cohorts. Empty means the same intro." value={f.govGoals} onChange={(v) => set("govGoals", v)} rows={5} />
      <Area label="A peek at next week" hint="Shown at the bottom, marked subject to change." value={f.nextWeek} onChange={(v) => set("nextWeek", v)} rows={4} />
      <Area label="Governance peek at next week" hint="For governance cohorts. Empty means the same." value={f.govNextWeek} onChange={(v) => set("govNextWeek", v)} rows={4} />
      <Area label="Facilitator guide" hint="Only facilitators see this." value={f.guide} onChange={(v) => set("guide", v)} rows={12} />
      <p className="mt-2 text-[12px] text-muted">Formatting: **bold**, - bullet lists, ### headings, [link text](https://…).</p>
      <div className="mt-4 flex items-center gap-3">
        <button type="submit" className="btn btn-primary" disabled={state === "saving"}>
          {state === "saving" ? "Saving…" : "Save draft"}
        </button>
        {state === "saved" && <span className="text-[13px] text-muted">Saved to the draft. Publish to put it on dashboards.</span>}
        {error && <span className="text-[13px] text-danger">{error}</span>}
      </div>
    </form>
  );
}

// Paste links; titles and reading times are filled in automatically.
function AddReadings({ week, readings }: { week: number; readings: Reading[] }) {
  const [links, setLinks] = useState("");
  const [note, setNote] = useState("");
  const [section, setSection] = useState("Core");
  const [custom, setCustom] = useState("");
  const [partOf, setPartOf] = useState("");
  const [result, setResult] = useState("");
  const { state, error, run } = useSave();
  const count = links.split(/\s+/).filter((l) => /^https?:\/\//i.test(l)).length;
  const sections = [...new Set([...SECTIONS, ...readings.map((r) => r.section)])];
  const parents = readings.filter((r) => !r.partOf);

  return (
    <form
      className="card mt-4 space-y-4 p-4 sm:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        setResult("");
        run<{ added: number; missing: number }>(
          "POST",
          "/api/admin/readings",
          { week, links, note, section: section === "__other" ? custom : section, partOf },
          (d) => {
            setLinks("");
            setNote("");
            setPartOf("");
            setResult(
              `Added ${d.added} ${d.added === 1 ? "reading" : "readings"}.` +
                (d.missing ? ` ${d.missing} couldn't be looked up fully; fill in the title or time below.` : ""),
            );
          },
        );
      }}
    >
      <label className="block">
        <span className="text-[13px] font-semibold">Add readings</span>
        <span className="ml-2 text-[12px] text-muted">Paste links, one per line. Titles and reading times are filled in for you.</span>
        <textarea className="field mt-1" rows={3} placeholder="https://…" value={links} onChange={(e) => setLinks(e.target.value)} />
      </label>
      {count <= 1 && (
        <label className="block">
          <span className="text-[13px] font-semibold">Note</span>
          <span className="ml-2 text-[12px] text-muted">Optional, shown under the link.</span>
          <input className="field mt-1" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      )}
      <div>
        <Chips label="Section" size="sm" options={[...sections, "__other"]} value={section} onChange={setSection} format={(s) => (s === "__other" ? "Other…" : s)} />
        {section === "__other" && (
          <input className="field mt-2 max-w-[280px]" placeholder="Section name, e.g. Takeoff modelling" value={custom} onChange={(e) => setCustom(e.target.value)} />
        )}
      </div>
      {count <= 1 && parents.length > 0 && (
        <Chips
          label="Part of"
          size="sm"
          options={["", ...parents.map((r) => r.id)]}
          value={partOf}
          onChange={setPartOf}
          format={(id) => (id ? parents.find((r) => r.id === id)?.title ?? "" : "Its own reading")}
        />
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn btn-primary" disabled={state === "saving" || !count || (section === "__other" && !custom.trim())}>
          {state === "saving" ? "Looking up titles and times…" : count > 1 ? `Add ${count} readings` : "Add reading"}
        </button>
        {result && <span className="text-[13px] text-muted">{result}</span>}
        {error && <span className="text-[13px] text-danger">{error}</span>}
      </div>
    </form>
  );
}

type Suggestion = { id: string; title: string; time: string; reason: string; currentTitle: string; currentTime: string };

// Runs only when pressed, since it costs tokens. Suggestions are applied one
// by one or all at once; nothing changes otherwise.
function AiCheck({ week, readings }: { week: number; readings: Reading[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(null);

  async function check() {
    setBusy(true);
    setError("");
    const result = await send<{ suggestions: Suggestion[] }>("POST", "/api/admin/readings/check", { week });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setSuggestions(result.data.suggestions);
  }

  async function apply(list: Suggestion[]) {
    setError("");
    for (const s of list) {
      const r = readings.find((x) => x.id === s.id);
      if (!r) continue;
      const result = await send("PATCH", "/api/admin/readings", { id: r.id, title: s.title, url: r.url, section: r.section, time: s.time, note: r.note, partOf: r.partOf });
      if (!result.ok) return setError(result.error);
      setSuggestions((cur) => cur?.filter((x) => x.id !== s.id) ?? null);
    }
    router.refresh();
  }

  return (
    <div className="w-full sm:w-auto">
      <button type="button" className="btn btn-secondary px-3 py-1.5 text-[13px]" disabled={busy || !readings.length} onClick={check}>
        {busy ? "Checking…" : "Check titles and times with AI"}
      </button>
      {error && <p className="mt-2 text-[13px] text-danger">{error}</p>}
      {suggestions && (
        <div className="card mt-3 w-full p-4 sm:min-w-[520px]">
          {suggestions.length === 0 ? (
            <p className="text-[14px]">Everything looks right.</p>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <p className="text-[14px] font-semibold">{suggestions.length} suggested {suggestions.length === 1 ? "change" : "changes"}</p>
                <button type="button" className="btn btn-primary px-3 py-1 text-[12.5px]" onClick={() => apply(suggestions)}>
                  Apply all
                </button>
              </div>
              <ul className="mt-3 space-y-3">
                {suggestions.map((s) => (
                  <li key={s.id} className="text-[13.5px]">
                    {s.title !== s.currentTitle && (
                      <p>
                        <span className="text-muted line-through">{s.currentTitle}</span> → <span className="font-semibold">{s.title}</span>
                      </p>
                    )}
                    {s.time !== s.currentTime && (
                      <p>
                        {s.title === s.currentTitle && <span className="font-semibold">{s.title}: </span>}
                        <span className="text-muted line-through">{s.currentTime || "no time"}</span> → <span className="font-semibold">{s.time}</span>
                      </p>
                    )}
                    <p className="text-[12.5px] text-muted">{s.reason}</p>
                    <button type="button" className="mt-1 text-[12.5px] font-semibold text-accent hover:underline" onClick={() => apply([s])}>
                      Apply
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}

type Draft = { title: string; url: string; section: string; time: string; note: string; partOf: string; tracks: string[]; tag: string; heading: string; insteadOf: string };

function ReadingFields({ d, set, others }: { d: Draft; set: <K extends keyof Draft>(k: K, v: Draft[K]) => void; others: Reading[] }) {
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
        <input className="field mt-1" value={d.section} onChange={(e) => set("section", e.target.value)} />
      </label>
      <label className="block">
        <span className="text-[13px] font-semibold">Time</span>
        <input className="field mt-1" placeholder="e.g. 15 min" value={d.time} onChange={(e) => set("time", e.target.value)} />
      </label>
      <label className="block">
        <span className="text-[13px] font-semibold">Tag</span>
        <input className="field mt-1" placeholder="e.g. Recommended" value={d.tag} onChange={(e) => set("tag", e.target.value)} />
      </label>
      <label className="block">
        <span className="text-[13px] font-semibold">Heading</span>
        <input className="field mt-1" placeholder="e.g. Inner misalignment" value={d.heading} onChange={(e) => set("heading", e.target.value)} />
      </label>
      <label className="block sm:col-span-3">
        <span className="text-[13px] font-semibold">Note</span>
        <input className="field mt-1" placeholder="Optional line under the link" value={d.note} onChange={(e) => set("note", e.target.value)} />
      </label>
      <fieldset className="sm:col-span-3">
        <legend className="text-[13px] font-semibold">
          Tracks <span className="ml-1 font-normal text-muted">None picked means every track</span>
        </legend>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {CURRICULA.map(({ track }) => {
            const on = d.tracks.includes(track);
            return (
              <button
                key={track}
                type="button"
                aria-pressed={on}
                onClick={() => set("tracks", on ? d.tracks.filter((t) => t !== track) : [...d.tracks, track])}
                className={`border px-2.5 py-1 text-[12.5px] font-semibold ${on ? "border-accent bg-accent text-white" : "border-line text-text-secondary hover:border-accent hover:text-accent"}`}
              >
                {track}
              </button>
            );
          })}
        </div>
      </fieldset>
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
      {others.length > 0 && (
        <div className="sm:col-span-3">
          <Chips
            label="Instead of"
            size="sm"
            options={["", ...others.map((r) => r.id)]}
            value={d.insteadOf}
            onChange={(v) => set("insteadOf", v)}
            format={(id) => (id ? others.find((r) => r.id === id)?.title ?? "" : "Not a stand-in")}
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
    tracks: reading.tracks,
    tag: reading.tag,
    heading: reading.heading,
    insteadOf: reading.insteadOf,
  });
  const { state, error, run } = useSave();

  function moveTo(target: number) {
    const next = [...order];
    next.splice(index, 1);
    next.splice(target, 0, reading.id);
    run("PATCH", "/api/admin/readings", { order: next });
  }

  return (
    <li className={`border-b border-line py-3 last:border-b-0 ${reading.partOf ? "pl-6" : ""}`}>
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
                    if (confirm(`Delete "${reading.title}" from the draft? Fellows' ratings of it are kept in Airtable.`)) run("DELETE", "/api/admin/readings", { id: reading.id });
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
                  {reading.time ? ` · ${reading.time}` : " · no time"}
                  {reading.url && ` · ${reading.url}`}
                </p>
                {reading.note && <p className="text-[13px] text-text-secondary">{reading.note}</p>}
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

function Area({ label, hint, value, onChange, rows }: { label: string; hint: string; value: string; onChange: (v: string) => void; rows: number }) {
  return (
    <label className="mt-4 block">
      <span className="text-[13px] font-semibold">{label}</span>
      <span className="ml-2 text-[12px] text-muted">{hint}</span>
      <textarea className="field mt-1 font-mono text-[13px]" rows={rows} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
