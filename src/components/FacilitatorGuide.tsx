"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { send, useAutosave } from "@/lib/client";
import Markdown from "./Markdown";

// The week's facilitator guide. A facilitator can edit their own copy, which
// only they see, saved as they type; "Use original" drops their edits.
export default function FacilitatorGuide({
  week,
  original,
  personal,
  editable,
}: {
  week: number;
  original: string;
  personal: string;
  editable: boolean;
}) {
  const router = useRouter();
  const [mine, setMine] = useState(personal);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const shown = mine.trim() ? mine : original;

  async function save(guide: string) {
    setBusy(true);
    setError("");
    const result = await send("PUT", "/api/notes", { week, guide });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setMine(guide);
    setEditing(false);
    router.refresh();
  }

  return (
    <section className="card px-6 py-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span>{mine.trim() && !editing && <span className="rounded-full bg-amber-mist px-2 py-0.5 text-[11px] font-semibold text-plum-deep">Your version</span>}</span>
        <div className="flex items-center gap-3 text-[13px] font-semibold">
          {editable && !editing && (
            <>
              <button
                type="button"
                className="text-muted hover:text-accent"
                onClick={() => setEditing(true)}
              >
                Edit
              </button>
              {mine.trim() && (
                <button
                  type="button"
                  className="text-muted hover:text-accent"
                  disabled={busy}
                  onClick={() => confirm("Drop your edits and go back to the original guide?") && save("")}
                >
                  Use original
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {editing ? (
        <GuideEditor
          week={week}
          initial={shown}
          onDone={(text) => {
            setMine(text === original ? "" : text);
            setEditing(false);
            router.refresh();
          }}
        />
      ) : shown.trim() ? (
        <Markdown>{shown}</Markdown>
      ) : (
        <p className="text-[15px] text-muted">There&apos;s no guide for this week yet.</p>
      )}
      {error && <p className="mt-3 text-[13px] text-danger">{error}</p>}
    </section>
  );
}

// Editing their copy: saved a moment after they stop typing, with Saving…
// and Saved beside the Done button.
function GuideEditor({ week, initial, onDone }: { week: number; initial: string; onDone: (text: string) => void }) {
  const [draft, setDraft] = useState(initial);
  const { state, error, flush } = useAutosave(draft, (guide) => send("PUT", "/api/notes", { week, guide }), 800);
  return (
    <div>
      <textarea
        className="field min-h-[420px] font-mono text-[13px] leading-relaxed"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={flush}
        aria-label="Your copy of the facilitator guide"
      />
      <div className="mt-3 flex items-center gap-3">
        <button
          type="button"
          className="btn btn-primary px-3 py-1.5 text-[13px]"
          onClick={async () => {
            await flush();
            onDone(draft);
          }}
        >
          Done
        </button>
        <span className={`text-[12.5px] ${state === "error" ? "text-danger" : "text-muted"}`}>
          {state === "saving" ? "Saving…" : state === "saved" ? "Saved" : state === "error" ? error || "Not saved" : "Saves as you type"}
        </span>
      </div>
    </div>
  );
}
