"use client";

import { useState } from "react";
import Chips from "@/components/Chips";

// The Readings and guides tab: an overview of every reading and how it was
// rated, or the week editor.
export default function ContentModes({ overview, editor }: { overview: React.ReactNode; editor: React.ReactNode }) {
  const [mode, setMode] = useState<"overview" | "edit">("overview");
  return (
    <div>
      <div className="mb-5">
        <Chips size="sm" options={["overview", "edit"] as const} value={mode} onChange={setMode} format={(m) => (m === "overview" ? "Overview" : "Edit weeks")} />
      </div>
      <div hidden={mode !== "overview"}>{overview}</div>
      <div hidden={mode !== "edit"}>{editor}</div>
    </div>
  );
}
