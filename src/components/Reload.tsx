"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { send } from "@/lib/client";

// In the top bar: reads everything on the page fresh from Airtable, rather
// than from the cache (which is at most a minute old).
export default function Reload() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        setError("");
        const result = await send("GET", "/api/refresh");
        if (!result.ok) setError(result.error);
        router.refresh();
        setTimeout(() => setBusy(false), 1200);
      }}
      aria-label="Reload from Airtable"
      title={error || "Reload from Airtable"}
      className={`flex h-9 w-9 items-center justify-center hover:text-accent ${error ? "text-danger" : "text-text-secondary"}`}
    >
      <svg width="17" height="17" viewBox="0 0 20 20" aria-hidden className={busy ? "animate-spin" : ""}>
        <path d="M16 10a6 6 0 1 1-1.8-4.3M16 3.5v3.5h-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
