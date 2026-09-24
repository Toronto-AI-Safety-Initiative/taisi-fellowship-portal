"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { send } from "@/lib/client";
import Markdown from "./Markdown";

// The week's facilitator guide. A facilitator can edit their own copy, which
// only they see; "Use original" drops their edits.
export default function FacilitatorGuide({
  week,
  original,
  personal,
  editable,
  pin,
}: {
  week: number;
  original: string;
  personal: string;
  editable: boolean;
  pin: { href: string; pinned: boolean };
}) {
  const router = useRouter();
  const [mine, setMine] = useState(personal);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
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
                onClick={() => {
                  setDraft(shown);
                  setEditing(true);
                }}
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
          <PinLink {...pin} />
        </div>
      </div>

      {editing ? (
        <div>
          <textarea
            className="field min-h-[420px] font-mono text-[13px] leading-relaxed"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-label="Your copy of the facilitator guide"
          />
          <div className="mt-3 flex items-center gap-3">
            <button type="button" className="btn btn-primary px-3 py-1.5 text-[13px]" disabled={busy} onClick={() => save(draft)}>
              {busy ? "Saving…" : "Save"}
            </button>
            <button type="button" className="btn btn-secondary px-3 py-1.5 text-[13px]" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : shown.trim() ? (
        <Markdown>{shown}</Markdown>
      ) : (
        <p className="text-[15px] text-muted">There&apos;s no guide for this week yet.</p>
      )}
      {error && <p className="mt-3 text-[13px] text-danger">{error}</p>}
    </section>
  );
}

export function PinLink({ href, pinned }: { href: string; pinned: boolean }) {
  return (
    <Link href={href} scroll={false} className="flex items-center gap-1.5 text-muted hover:text-accent" title={pinned ? "Unpin" : "Keep this beside whatever tab you open"}>
      <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden>
        <path
          d="M9.5 1.5l5 5-2 .5-2.5 2.5.5 3-1.5 1.5-3-3-3.5 3.5M5.5 8.5l-3-3L4 4l3 .5L9.5 2z"
          fill={pinned ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
      </svg>
      {pinned ? "Unpin" : "Pin"}
    </Link>
  );
}
