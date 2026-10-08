"use client";

import { useState } from "react";
import Chips from "./Chips";

// A week's page can be read as the other track has it. The page always opens
// on the cohort's own track (the first view); the choice isn't remembered.
export default function TrackSwitch({ views }: { views: { label: string; content: React.ReactNode }[] }) {
  const [shown, setShown] = useState(views[0].label);
  return (
    <>
      <div className="mb-5">
        <Chips size="sm" options={views.map((v) => v.label)} value={shown} onChange={setShown} />
      </div>
      {views.find((v) => v.label === shown)?.content}
    </>
  );
}
