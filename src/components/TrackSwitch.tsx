"use client";

import { useState } from "react";

// A week's page can be read as the other track has it: one dashed button at
// the right opens it, and Back returns to the cohort's own. The page always
// opens on the cohort's own track; the choice isn't remembered.
export default function TrackSwitch({ views }: { views: { label: string; content: React.ReactNode; warning?: string }[] }) {
  const [other, setOther] = useState(false);
  const [own, alt] = views;
  return (
    <>
      <div className="mb-5 flex justify-end">
        {other ? (
          <button type="button" onClick={() => setOther(false)} className="btn btn-secondary px-3 py-1.5 text-[13px]">
            ← Back to the {own.label.toLowerCase()}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setOther(true)}
            className="rounded-[10px] border border-dashed border-text-secondary/50 px-3 py-1.5 text-[13px] font-semibold text-text-secondary hover:border-accent hover:text-accent"
          >
            See the {alt.label.toLowerCase()}
          </button>
        )}
      </div>
      {other && alt.warning && (
        <p role="status" className="mb-5 rounded-xl border border-amber bg-amber-mist px-4 py-3 text-[14px] font-semibold text-plum-deep">
          {alt.warning}
        </p>
      )}
      {other ? alt.content : own.content}
    </>
  );
}
