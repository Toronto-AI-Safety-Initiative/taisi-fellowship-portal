"use client";

import { useState } from "react";
import Chips from "./Chips";

// A governance cohort's week can be read as the technical track has it. The
// page always opens on the governance version; the choice isn't remembered.
export default function TrackSwitch({ governance, technical }: { governance: React.ReactNode; technical: React.ReactNode }) {
  const [track, setTrack] = useState<"governance" | "technical">("governance");
  return (
    <>
      <div className="mb-5">
        <Chips
          size="sm"
          options={["governance", "technical"] as const}
          value={track}
          onChange={setTrack}
          format={(t) => (t === "governance" ? "Governance curriculum" : "Technical curriculum")}
        />
      </div>
      {track === "governance" ? governance : technical}
    </>
  );
}
